import type Phaser from 'phaser';
import { BOUNCE_LOOK } from '../../../data/skillLooks';
import { MAX_BOOMERANGS } from '../../../data/skills';
import type { EnemySystem } from '../../../enemies/EnemySystem';
import type { Player } from '../../../player/Player';
import { FRAME_MS } from '../../../run/rules/runClock';
import { isSkillEnabled } from '../../../run/runOverrides';
import { registerPool } from '../../../shared/poolRegistry';
import { TEXTURE_KEYS } from '../../../shared/textureKeys';
import { spearLookTint, type HitLookFlags } from '../../rules/passiveLooks';
import { advanceBoomerang, fanAngle } from '../../rules/bounce';
import { findNearestInRange } from '../../rules/targeting';
import type { OwnedSkill } from '../../SkillLoadout';
import type { FreeThrower, SkillKindBehaviour, SkillModuleHooks } from '../skillKind';
import type { SkillDef, SkillId } from '../../../data/skills';
import type { SkillStats } from '../../rules/skillStats';
import { Boomerang, type BoomerangLaunch } from './Boomerang';

/**
 * The bounce kind (Spear Boomerang): each owned bounce skill, when its cooldown is ready and an
 * enemy is within its range, throws `count` spears from a pool of `MAX_BOOMERANGS`, fanned apart
 * around the nearest enemy. A spear flies straight out to the full range (it pierces everything,
 * so it does not stop at the target), turns, and flies back to the player's current position;
 * every enemy it touches is hit once per direction. The cooldown starts at the throw. With no
 * enemy in range, or too few free spears, nothing is thrown and the cooldown stays ready. The
 * spears move in single run-clock frames so a fast spear cannot skip a small enemy.
 */
export class BoomerangThrower implements SkillKindBehaviour, FreeThrower {
  /** Spears thrown this run (not casts: a 3-spear throw counts 3). */
  thrownCount = 0;
  /** Tint of the latest spear thrown; null before the first. */
  lastTint: number | null = null;
  /** Enemy hits this run (one per enemy per spear per direction). */
  hitCount = 0;

  private readonly spears: Boomerang[] = [];
  private activeSpears = 0;
  /** Refilled for every spear thrown (no allocation per throw). */
  private readonly launchSpec: BoomerangLaunch = {
    x: 0,
    y: 0,
    dirX: 1,
    dirY: 0,
    tint: 0xffffff,
    damage: 0,
    sourceId: 'spearBoomerang',
    hitRadius: 0,
    range: 0,
    speedPxPerSecond: 0,
  };

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    private readonly enemies: EnemySystem,
    private readonly hooks: SkillModuleHooks,
    private readonly lookFlags: HitLookFlags,
  ) {
    const enemyPoolSize = enemies.members().length;
    for (let index = 0; index < MAX_BOOMERANGS; index++) {
      const image = scene.add
        .image(0, 0, TEXTURE_KEYS.lineThrust)
        .setDepth(1.7)
        .setOrigin(0.5, 0.5)
        .setVisible(false);
      this.spears.push(new Boomerang(image, enemyPoolSize));
    }
  }

  /** Adds the spear pool to the registry; called by the scene after every other pool exists. */
  registerPools(): void {
    registerPool({
      name: 'boomerangs',
      active: () => this.activeSpears,
      total: () => MAX_BOOMERANGS,
    });
  }

  /** Spears in the air right now. */
  activeCount(): number {
    return this.activeSpears;
  }

  updateBeforePhysics(): void {
    // Spears fly and hit after physics (see updateAfterPhysics).
  }

  /**
   * Flies the spears frame by frame, then throws for every owned bounce skill that is ready.
   * Stops once the run has ended. No allocation.
   */
  updateAfterPhysics(skills: readonly OwnedSkill[], tickedFrames: number, nowMs: number): void {
    for (let frame = 0; frame < tickedFrames && !this.hooks.isRunEnded(); frame++) {
      this.flyAll();
    }
    for (let i = 0; i < skills.length; i++) {
      const skill = skills[i]!;
      if (skill.def.kind !== 'bounce') continue;
      if (this.hooks.isRunEnded()) return;
      if (tickedFrames > 0 && isSkillEnabled(skill.def.id) && skill.cooldown.isReady(nowMs)) {
        this.tryThrow(skill, nowMs);
      }
    }
  }

  onSkillAdded(): void {
    // The pool is shared by every bounce skill; a new one needs nothing of its own.
  }

  onSkillRemoved(): void {
    // Nothing is kept per skill by id: slots follow the loadout order, and the evolution hides the looks.
  }

  onSkillLevelChanged(): void {
    // Count, damage, range and speed are read from the skill's stats on every throw.
  }

  /** Takes every spear out of the air (the run ended, or an evolution replaced the skill). */
  hideEffects(): void {
    for (let index = 0; index < this.spears.length; index++) this.spears[index]!.release();
    this.activeSpears = 0;
  }

  /** Called from the scene's SHUTDOWN (plain images do not destroy themselves). */
  destroy(): void {
    for (let index = 0; index < this.spears.length; index++) this.spears[index]!.image.destroy();
  }

  /** Advances every spear in the air by one run-clock frame and hits what it touches. */
  private flyAll(): void {
    for (let index = 0; index < this.spears.length; index++) {
      const spear = this.spears[index]!;
      if (spear.active) this.flyOne(spear);
      if (this.hooks.isRunEnded()) return;
    }
  }

  private flyOne(spear: Boomerang): void {
    const stepPx = (spear.speedPxPerSecond * FRAME_MS) / 1000;
    const step = advanceBoomerang(
      spear.flight,
      stepPx,
      this.player.x,
      this.player.y,
      spear.range,
      BOUNCE_LOOK.catchRadiusPx,
    );
    spear.flightMs += FRAME_MS;
    if (step === 'caught' || spear.flightMs > BOUNCE_LOOK.maxFlightMs) {
      this.release(spear);
      return;
    }
    spear.image
      .setPosition(spear.flight.x, spear.flight.y)
      .setRotation(spear.image.rotation + this.spinPerFrameRad());
    this.hitTouching(spear);
    // The turn point still belongs to the outbound hits; the marks reset after them.
    if (step === 'turned') spear.clearHits();
  }

  /** Hits every active enemy within the spear's radius plus its own that this leg has not hit yet. */
  private hitTouching(spear: Boomerang): void {
    const members = this.enemies.members();
    for (let index = 0; index < members.length && !this.hooks.isRunEnded(); index++) {
      const enemy = members[index]!;
      if (!enemy.active || spear.hasHit(index, enemy.lifeId)) continue;
      const dx = enemy.x - spear.flight.x;
      const dy = enemy.y - spear.flight.y;
      const reach = spear.hitRadius + enemy.def.radius;
      if (dx * dx + dy * dy > reach * reach) continue;
      spear.markHit(index, enemy.lifeId);
      this.hitCount++;
      this.hooks.hitEnemy(enemy, spear.damage, spear.sourceId);
    }
  }

  /** Throws `count` spears at the nearest enemy in range, if enough spears are free. */
  private tryThrow(skill: OwnedSkill, nowMs: number): void {
    const stats = skill.stats;
    const members = this.enemies.members();
    const targetIndex = findNearestInRange(this.player.x, this.player.y, members, stats.range);
    if (targetIndex < 0 || this.freeSpears() < stats.count) return;
    skill.cooldown.tryFire(nowMs);
    this.hooks.onCast(skill.def, nowMs);
    const target = members[targetIndex]!;
    const dx = target.x - this.player.x;
    const dy = target.y - this.player.y;
    // An enemy exactly on the player gives no direction: throw to the right.
    const baseAngleRad = dx === 0 && dy === 0 ? 0 : Math.atan2(dy, dx);
    for (let k = 0; k < stats.count; k++) {
      this.throwOne(
        skill.def,
        stats,
        fanAngle(baseAngleRad, k, stats.count, BOUNCE_LOOK.fanSpreadDeg),
        skill.def.id,
      );
    }
  }

  /**
   * Throws one spear of `def` with `stats` toward (targetX, targetY) outside any cast: no cooldown,
   * no cast look. Counts as a thrown spear. False when the pool is full. `sourceId` is the skill
   * credited with the spear's damage in the tally.
   */
  throwFree(
    def: SkillDef,
    stats: SkillStats,
    targetX: number,
    targetY: number,
    sourceId: SkillId,
  ): boolean {
    if (this.freeSpears() < 1) return false;
    const dx = targetX - this.player.x;
    const dy = targetY - this.player.y;
    this.throwOne(def, stats, dx === 0 && dy === 0 ? 0 : Math.atan2(dy, dx), sourceId);
    return true;
  }

  /** Takes a free spear and launches it along `angleRad`. */
  private throwOne(def: SkillDef, stats: SkillStats, angleRad: number, sourceId: SkillId): void {
    const spear = this.takeFreeSpear();
    const spec = this.launchSpec;
    spec.x = this.player.x;
    spec.y = this.player.y;
    spec.dirX = Math.cos(angleRad);
    spec.dirY = Math.sin(angleRad);
    spec.tint = spearLookTint(def.color, this.lookFlags);
    this.lastTint = spec.tint;
    spec.damage = stats.damage;
    spec.sourceId = sourceId;
    spec.hitRadius = def.radius;
    spec.range = stats.range;
    spec.speedPxPerSecond = stats.speed;
    spear.launch(spec);
    this.activeSpears++;
    this.thrownCount++;
  }

  private freeSpears(): number {
    return MAX_BOOMERANGS - this.activeSpears;
  }

  /** The first spear not in the air; the caller checked that one is free. */
  private takeFreeSpear(): Boomerang {
    for (let index = 0; index < this.spears.length; index++) {
      if (!this.spears[index]!.active) return this.spears[index]!;
    }
    throw new Error('No free boomerang: the caller must check freeSpears first');
  }

  private release(spear: Boomerang): void {
    spear.release();
    this.activeSpears--;
  }

  /** Spin per run-clock frame in radians. */
  private spinPerFrameRad(): number {
    return (BOUNCE_LOOK.spinDegPerSecond * FRAME_MS * Math.PI) / (180 * 1000);
  }
}
