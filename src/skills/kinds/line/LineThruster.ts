import type Phaser from 'phaser';
import { MAX_LINE_THRUSTS } from '../../../data/skills';
import type { Enemy } from '../../../enemies/Enemy';
import type { EnemySystem } from '../../../enemies/EnemySystem';
import type { StatusApplication } from '../../../enemies/rules/statusTypes';
import type { Player } from '../../../player/Player';
import { isSkillEnabled } from '../../../run/runOverrides';
import { collectOnLine, lineEnd, pullDistance, type LinePoint } from '../../rules/line';
import { findNearestInRange } from '../../rules/targeting';
import type { OwnedSkill } from '../../SkillLoadout';
import { applyOnHitStatus, type OnHitStatusContext } from '../onHitStatus';
import type { SkillKindBehaviour, SkillModuleHooks } from '../skillKind';
import { LineLooks, type LineLookSpec } from './LineLooks';

/** `LineLookSpec` with writable fields: the one spec object this module refills per thrust. */
type MutableLookSpec = { -readonly [Field in keyof LineLookSpec]: LineLookSpec[Field] };

/**
 * The line kind (Spear Stab, Sonic Wave): each owned line skill, when its cooldown is ready and
 * an enemy is within its length, makes `count` instant thrusts. Thrust k aims at the k-th nearest
 * enemy within the length; every enemy whose centre is within half the width plus its radius of
 * the thrust's line (and not behind the player) is hit once per cast for full damage, pushed
 * along the thrust (`knockbackPx`) and rolled for the skill's on-hit status. All targets and all
 * lines are worked out before any damage. The looks are in `LineLooks`.
 */
export class LineThruster implements SkillKindBehaviour {
  /** Casts this run by all line skills together (the module is rebuilt per run). */
  firedCount = 0;
  /** Enemy hits this run (one per enemy per cast). */
  hitCount = 0;
  /** Status rolls drawn this run (one per enemy hit once a skill's status level is reached). */
  rolls = 0;
  readonly looks: LineLooks;

  /** Enemy-list index of each thrust's target, refilled per cast. */
  private readonly targetIndices: number[] = new Array<number>(MAX_LINE_THRUSTS).fill(-1);
  private readonly thrustDirX = new Float64Array(MAX_LINE_THRUSTS);
  private readonly thrustDirY = new Float64Array(MAX_LINE_THRUSTS);
  /** `collectOnLine` output for one thrust, sized to the enemy pool. */
  private readonly lineBuffer: number[];
  /** Enemies hit by this cast in the order found, sized to the enemy pool. */
  private readonly hitBuffer: number[];
  /** Per enemy-list index: the thrust that found it this cast, -1 otherwise (reset after each cast). */
  private readonly foundByThrust: Int8Array;
  private readonly lineEndPoint: LinePoint = { x: 0, y: 0 };
  /** Refilled for every thrust and handed to the looks (no allocation per cast). */
  private readonly lookSpec: MutableLookSpec = {
    isWave: false,
    isPhantom: false,
    color: 0xffffff,
    fromX: 0,
    fromY: 0,
    toX: 0,
    toY: 0,
    angleDeg: 0,
    widthPx: 0,
  };
  private readonly statusContext: OnHitStatusContext;

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    private readonly enemies: EnemySystem,
    private readonly hooks: SkillModuleHooks,
  ) {
    const application: StatusApplication = { durationMs: 0, strength: 0, sourceX: 0, sourceY: 0 };
    this.statusContext = { hooks, application, player, result: { rolled: false, outcome: null } };
    const poolSize = enemies.members().length;
    this.lineBuffer = new Array<number>(poolSize).fill(0);
    this.hitBuffer = new Array<number>(poolSize).fill(0);
    this.foundByThrust = new Int8Array(poolSize).fill(-1);
    this.looks = new LineLooks(scene, player);
  }

  updateBeforePhysics(): void {
    // Thrusts land after physics (see updateAfterPhysics).
  }

  /** Runs every owned line skill in the order taken; stops once the run has ended. No allocation. */
  updateAfterPhysics(skills: readonly OwnedSkill[], tickedFrames: number, nowMs: number): void {
    let slot = 0;
    for (let i = 0; i < skills.length; i++) {
      const skill = skills[i]!;
      if (skill.def.kind !== 'line') continue;
      if (this.hooks.isRunEnded()) return;
      if (tickedFrames > 0 && isSkillEnabled(skill.def.id) && skill.cooldown.isReady(nowMs)) {
        this.tryCast(slot, skill, nowMs);
      }
      slot++;
    }
    this.looks.update(nowMs);
  }

  onSkillAdded(): void {
    // A new line skill starts with its looks hidden and its cooldown ready.
  }

  onSkillRemoved(): void {
    // Nothing is kept per skill by id: slots follow the loadout order, and the evolution hides the looks.
  }

  onSkillLevelChanged(): void {
    // Length, width, count and damage are read from the skill's stats on every cast.
  }

  /** Hides every look (the run ended, or an evolution moved the line slots). */
  hideEffects(): void {
    this.looks.hide();
  }

  /** Called from the scene's SHUTDOWN (plain images do not destroy themselves). */
  destroy(): void {
    this.looks.destroy();
  }

  /**
   * One cast: picks every thrust target and collects every enemy on the lines first, then fires
   * the cooldown and damages. With nothing within the length the cooldown stays ready.
   */
  private tryCast(slot: number, skill: OwnedSkill, nowMs: number): void {
    const stats = skill.stats;
    const members = this.enemies.members();
    const thrustCount = this.pickTargets(skill, members);
    if (thrustCount === 0) return;
    const hitTotal = this.collectHits(thrustCount, members, stats.range, stats.area / 2);
    skill.cooldown.tryFire(nowMs);
    this.firedCount++;
    this.hooks.onCast(skill.def, nowMs);
    this.startLooks(slot, skill, thrustCount, nowMs);
    for (let i = 0; i < hitTotal && !this.hooks.isRunEnded(); i++) {
      const enemyIndex = this.hitBuffer[i]!;
      this.hitEnemy(members[enemyIndex]!, skill, this.foundByThrust[enemyIndex]!);
    }
    // Reset only what this cast set (the buffer is sized to the whole pool).
    for (let i = 0; i < hitTotal; i++) this.foundByThrust[this.hitBuffer[i]!] = -1;
  }

  /**
   * Fills `targetIndices` and the thrust directions: thrust k aims at the k-th nearest active
   * enemy within the length. Stops at the first thrust with no target. Returns the thrust count
   * (0 = nothing in reach).
   */
  private pickTargets(skill: OwnedSkill, members: readonly Enemy[]): number {
    const stats = skill.stats;
    let thrusts = 0;
    for (let k = 0; k < stats.count && k < MAX_LINE_THRUSTS; k++) {
      const index = findNearestInRange(
        this.player.x,
        this.player.y,
        members,
        stats.range,
        this.targetIndices,
        k,
      );
      if (index < 0) break;
      this.targetIndices[k] = index;
      const target = members[index]!;
      const dx = target.x - this.player.x;
      const dy = target.y - this.player.y;
      const distance = Math.hypot(dx, dy);
      // An enemy exactly on the player gives no direction: thrust to the right.
      this.thrustDirX[k] = distance === 0 ? 1 : dx / distance;
      this.thrustDirY[k] = distance === 0 ? 0 : dy / distance;
      thrusts++;
    }
    return thrusts;
  }

  /**
   * Collects into `hitBuffer` every enemy on any thrust's line, each once (the first thrust wins)
   * and marks it in `foundByThrust`. Returns how many.
   */
  private collectHits(
    thrustCount: number,
    members: readonly Enemy[],
    length: number,
    halfWidth: number,
  ): number {
    const end = this.lineEndPoint;
    let hits = 0;
    for (let k = 0; k < thrustCount; k++) {
      this.endOfThrust(k, length, end);
      const found = collectOnLine(
        this.player.x,
        this.player.y,
        end.x,
        end.y,
        halfWidth,
        members,
        this.lineBuffer,
      );
      for (let i = 0; i < found; i++) {
        const enemyIndex = this.lineBuffer[i]!;
        if (this.foundByThrust[enemyIndex]! >= 0) continue;
        this.foundByThrust[enemyIndex] = k;
        this.hitBuffer[hits] = enemyIndex;
        hits++;
      }
    }
    return hits;
  }

  /** Writes the far end of thrust `k`'s line (the player's centre plus the unit direction times `length`). */
  private endOfThrust(k: number, length: number, out: LinePoint): void {
    lineEnd(
      this.player.x,
      this.player.y,
      this.player.x + this.thrustDirX[k]!,
      this.player.y + this.thrustDirY[k]!,
      length,
      out,
    );
  }

  /** Starts one look per thrust, from the player to the end of its line. */
  private startLooks(slot: number, skill: OwnedSkill, thrustCount: number, nowMs: number): void {
    const end = this.lineEndPoint;
    for (let k = 0; k < thrustCount; k++) {
      this.endOfThrust(k, skill.stats.range, end);
      const spec = this.lookSpec;
      spec.isWave = skill.def.look === 'wave';
      spec.isPhantom = skill.def.look === 'phantom';
      spec.color = skill.def.color;
      spec.fromX = this.player.x;
      spec.fromY = this.player.y;
      spec.toX = end.x;
      spec.toY = end.y;
      spec.angleDeg = (Math.atan2(this.thrustDirY[k]!, this.thrustDirX[k]!) * 180) / Math.PI;
      spec.widthPx = skill.stats.area;
      this.looks.start(slot, k, nowMs, spec);
    }
  }

  /**
   * Damage, then the push along the thrust, then the on-hit status of one enemy. The status roll
   * is drawn (and counted) even when the hit killed the enemy, so the `combat` sequence depends
   * only on hit order.
   */
  private hitEnemy(enemy: Enemy, skill: OwnedSkill, thrust: number): void {
    this.hooks.hitEnemy(enemy, skill.stats.damage);
    if (this.hooks.isRunEnded()) return;
    this.hitCount++;
    if (skill.def.knockbackPx > 0) {
      this.pushAlongThrust(enemy, skill.def.knockbackPx, thrust, 1);
    }
    if (skill.def.pullToPx !== null) this.pullAlongThrust(enemy, skill.def.pullToPx, thrust);
    if (applyOnHitStatus(enemy, skill, this.statusContext).rolled) this.rolls++;
  }

  /**
   * Pulls `enemy` along the thrust toward the player until it is `pullToPx` from the player
   * (measured along the thrust), never outward: an enemy already that close stays put.
   */
  private pullAlongThrust(enemy: Enemy, pullToPx: number, thrust: number): void {
    const alongPx =
      (enemy.x - this.player.x) * this.thrustDirX[thrust]! +
      (enemy.y - this.player.y) * this.thrustDirY[thrust]!;
    const distancePx = pullDistance(alongPx, pullToPx);
    // A 0 px knockback would still stall the enemy and cancel a push in progress.
    if (distancePx > 0) this.pushAlongThrust(enemy, distancePx, thrust, -1);
  }

  /**
   * Pushes `enemy` `distancePx` along the thrust (`direction` 1 = away from the player, -1 = back
   * toward it). The shared knockback status pushes away from a source point, so the source is the
   * enemy's own position moved by the unit thrust vector the other way: the push is exactly along
   * the line, also for an enemy hit off-axis.
   */
  private pushAlongThrust(
    enemy: Enemy,
    distancePx: number,
    thrust: number,
    direction: 1 | -1,
  ): void {
    const application = this.statusContext.application;
    application.durationMs = 0;
    application.strength = distancePx;
    application.sourceX = enemy.x - this.thrustDirX[thrust]! * direction;
    application.sourceY = enemy.y - this.thrustDirY[thrust]! * direction;
    this.hooks.applyStatus(enemy, 'knockback', application);
  }
}
