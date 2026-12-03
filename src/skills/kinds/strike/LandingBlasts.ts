import type Phaser from 'phaser';
import { COUNTER_LOOK, LANDING_BURST_LOOK } from '../../../data/skillLooks';
import { MAX_PENDING_LANDINGS, NOVA_RING_START_FRACTION, type SkillId } from '../../../data/skills';
import type { Enemy } from '../../../enemies/Enemy';
import type { EnemySystem } from '../../../enemies/EnemySystem';
import type { StatusApplication } from '../../../enemies/rules/statusTypes';
import { registerPool } from '../../../shared/poolRegistry';
import { TEXTURE_KEYS } from '../../../shared/textureKeys';
import { collectLandingBlastHits, landingBlastDamage } from '../../rules/launch';
import { fadeAlpha } from '../../rules/skillLooks';
import { novaRingScale } from '../../rules/novaLook';
import type { SkillLandingBlast } from '../../rules/skillTypes';
import type { SkillHooks } from '../skillKind';

/**
 * Storm Blast's landing blasts. Each launched target is tracked until its push ends (or it dies or
 * is released); then a blast goes off where it landed: every other enemy whose centre is within the
 * blast radius takes a fraction of the cast's hit damage and is pushed away from that point. A
 * target the cast hit already killed blasts at once, where it stood. All storage is preallocated
 * (`MAX_PENDING_LANDINGS` entries and as many burst rings, pool `landingBursts`); no RNG, run clock
 * only, so a pause freezes it.
 */
export class LandingBlasts {
  /** Blasts that went off this run. */
  blastCount = 0;
  /** Enemies hit by those blasts this run. */
  hitCount = 0;

  private readonly rings: Phaser.GameObjects.Image[] = [];
  private readonly ringStartMs = new Float64Array(MAX_PENDING_LANDINGS);
  /** Run-clock time until which each ring shows; 0 = hidden. */
  private readonly ringUntilMs = new Float64Array(MAX_PENDING_LANDINGS);
  private readonly ringFullScale = new Float64Array(MAX_PENDING_LANDINGS);
  private nextRing = 0;
  private visibleRings = 0;

  /** The tracked target of each entry; null = the entry is free. */
  private readonly tracked: (Enemy | null)[] = new Array<Enemy | null>(MAX_PENDING_LANDINGS).fill(
    null,
  );
  /** The target's life id at the cast: a different one means the slot was recycled. */
  private readonly lifeIds = new Float64Array(MAX_PENDING_LANDINGS);
  private readonly enemyIndices = new Int32Array(MAX_PENDING_LANDINGS);
  private readonly lastX = new Float64Array(MAX_PENDING_LANDINGS);
  private readonly lastY = new Float64Array(MAX_PENDING_LANDINGS);
  private readonly hitDamages = new Float64Array(MAX_PENDING_LANDINGS);
  private readonly radii = new Float64Array(MAX_PENDING_LANDINGS);
  private readonly pushes = new Float64Array(MAX_PENDING_LANDINGS);
  /** The skill each entry's blast is credited to in the damage tally (the id, so an evolution mid-flight keeps it). */
  private readonly sourceIds: SkillId[] = new Array<SkillId>(MAX_PENDING_LANDINGS).fill(
    'stormBlast',
  );

  /** Enemies one blast hits, sized to the enemy pool. */
  private readonly hitBuffer: number[];
  private readonly application: StatusApplication = {
    durationMs: 0,
    strength: 0,
    sourceX: 0,
    sourceY: 0,
  };

  constructor(
    scene: Phaser.Scene,
    private readonly enemies: EnemySystem,
    private readonly hooks: SkillHooks,
  ) {
    this.hitBuffer = new Array<number>(enemies.members().length).fill(0);
    for (let index = 0; index < MAX_PENDING_LANDINGS; index++) {
      this.rings.push(
        scene.add
          .image(0, 0, TEXTURE_KEYS.counterRing)
          .setTint(LANDING_BURST_LOOK.color)
          .setDepth(LANDING_BURST_LOOK.depth)
          .setVisible(false),
      );
    }
  }

  /** Adds the burst pool to the registry; called by the scene after the other evolution pools. */
  registerPools(): void {
    registerPool({
      name: 'landingBursts',
      active: () => this.visibleRings,
      total: () => MAX_PENDING_LANDINGS,
    });
  }

  /**
   * A launch strike just launched (or killed) `enemy`, whose list index is `enemyIndex` and which
   * stood at (castX, castY). A target that is no longer active blasts at once at that point; any
   * other waits for its push to end. With no free entry the blast goes off at once too (an
   * unreachable case at the preallocated size, kept so a blast is never lost). `sourceId` is the
   * skill credited with the blast's damage.
   */
  track(
    enemy: Enemy,
    enemyIndex: number,
    castX: number,
    castY: number,
    blast: SkillLandingBlast,
    hitDamage: number,
    nowMs: number,
    sourceId: SkillId,
  ): void {
    const damage = landingBlastDamage(hitDamage, blast.damageFraction);
    const entry = enemy.active ? this.freeEntry() : -1;
    if (entry < 0) {
      this.explode(castX, castY, enemyIndex, damage, blast.radiusPx, blast.pushPx, nowMs, sourceId);
      return;
    }
    this.tracked[entry] = enemy;
    this.lifeIds[entry] = enemy.lifeId;
    this.enemyIndices[entry] = enemyIndex;
    this.lastX[entry] = castX;
    this.lastY[entry] = castY;
    this.hitDamages[entry] = damage;
    this.radii[entry] = blast.radiusPx;
    this.pushes[entry] = blast.pushPx;
    this.sourceIds[entry] = sourceId;
  }

  /**
   * Once per frame, after the strikes cast: blasts every tracked target whose push has ended or
   * that is gone, at its last position, and animates the burst rings. Stops blasting once the run
   * has ended. No allocation.
   */
  update(nowMs: number): void {
    for (let entry = 0; entry < MAX_PENDING_LANDINGS; entry++) {
      const enemy = this.tracked[entry];
      if (enemy === null || enemy === undefined) continue;
      if (this.hooks.isRunEnded()) break;
      const gone = !enemy.active || enemy.lifeId !== this.lifeIds[entry];
      if (!gone && enemy.statuses.isPushed(nowMs)) {
        this.lastX[entry] = enemy.x;
        this.lastY[entry] = enemy.y;
        continue;
      }
      if (!gone) {
        this.lastX[entry] = enemy.x;
        this.lastY[entry] = enemy.y;
      }
      this.tracked[entry] = null;
      // A recycled slot holds a different enemy now, which the blast may hit.
      const recycled = enemy.lifeId !== this.lifeIds[entry];
      this.explode(
        this.lastX[entry]!,
        this.lastY[entry]!,
        recycled ? -1 : this.enemyIndices[entry]!,
        this.hitDamages[entry]!,
        this.radii[entry]!,
        this.pushes[entry]!,
        nowMs,
        this.sourceIds[entry]!,
      );
    }
    this.animateRings(nowMs);
  }

  /** Number of burst rings showing. */
  visibleBursts(): number {
    return this.visibleRings;
  }

  /** Drops every pending blast (the run ended). An evolution must not call this: targets are still flying. */
  dropPending(): void {
    for (let entry = 0; entry < MAX_PENDING_LANDINGS; entry++) this.tracked[entry] = null;
  }

  /** Hides the burst rings; pending blasts stay (an evolution elsewhere hides looks mid-flight). */
  hideEffects(): void {
    for (let entry = 0; entry < MAX_PENDING_LANDINGS; entry++) {
      this.ringUntilMs[entry] = 0;
      this.rings[entry]!.setVisible(false);
    }
    this.visibleRings = 0;
  }

  /** Called from the scene's SHUTDOWN (plain images do not destroy themselves). */
  destroy(): void {
    for (let index = 0; index < MAX_PENDING_LANDINGS; index++) this.rings[index]!.destroy();
  }

  private freeEntry(): number {
    for (let entry = 0; entry < MAX_PENDING_LANDINGS; entry++) {
      if (this.tracked[entry] === null) return entry;
    }
    return -1;
  }

  /** One blast at (x, y): damage then push for every other enemy in its radius, and the burst ring. */
  private explode(
    x: number,
    y: number,
    excludedIndex: number,
    damage: number,
    radiusPx: number,
    pushPx: number,
    nowMs: number,
    sourceId: SkillId,
  ): void {
    this.blastCount++;
    const members = this.enemies.members();
    const hitTotal = collectLandingBlastHits(
      x,
      y,
      radiusPx,
      excludedIndex,
      members,
      this.hitBuffer,
    );
    const application = this.application;
    for (let i = 0; i < hitTotal && !this.hooks.isRunEnded(); i++) {
      const enemy = members[this.hitBuffer[i]!]!;
      this.hooks.hitEnemy(enemy, damage, sourceId);
      this.hitCount++;
      if (this.hooks.isRunEnded() || !enemy.active) continue;
      application.durationMs = 0;
      application.strength = pushPx;
      application.sourceX = x;
      application.sourceY = y;
      this.hooks.applyStatus(enemy, 'knockback', application);
    }
    if (this.hooks.isRunEnded()) return;
    this.showRing(x, y, radiusPx, nowMs);
  }

  private showRing(x: number, y: number, radiusPx: number, nowMs: number): void {
    const ring = this.nextRing;
    this.nextRing = (this.nextRing + 1) % MAX_PENDING_LANDINGS;
    this.ringStartMs[ring] = nowMs;
    this.ringUntilMs[ring] = nowMs + LANDING_BURST_LOOK.ringMs;
    this.ringFullScale[ring] = radiusPx / COUNTER_LOOK.ringRadiusPx;
    this.rings[ring]!.setPosition(x, y);
  }

  private animateRings(nowMs: number): void {
    let visible = 0;
    for (let ring = 0; ring < MAX_PENDING_LANDINGS; ring++) {
      const image = this.rings[ring]!;
      if (nowMs >= this.ringUntilMs[ring]!) {
        image.setVisible(false);
        continue;
      }
      visible++;
      const elapsedMs = nowMs - this.ringStartMs[ring]!;
      image
        .setScale(
          novaRingScale(
            this.ringFullScale[ring]!,
            elapsedMs,
            LANDING_BURST_LOOK.ringMs,
            NOVA_RING_START_FRACTION,
          ),
        )
        .setAlpha(fadeAlpha(elapsedMs, LANDING_BURST_LOOK.ringMs))
        .setVisible(true);
    }
    this.visibleRings = visible;
  }
}
