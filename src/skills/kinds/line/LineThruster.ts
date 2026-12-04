import type Phaser from 'phaser';
import { LINE_THRUST_GAP_MS, MAX_LINE_TARGETS } from '../../../data/skills';
import type { Enemy } from '../../../enemies/Enemy';
import type { EnemySystem } from '../../../enemies/EnemySystem';
import type { StatusApplication } from '../../../enemies/rules/statusTypes';
import type { Player } from '../../../player/Player';
import { isSkillEnabled } from '../../../run/runOverrides';
import { spearLookTint, type HitLookFlags } from '../../rules/passiveLooks';
import { collectOnLine, lineEnd, pullDistance, type LinePoint } from '../../rules/line';
import { findNearestInRange } from '../../rules/targeting';
import type { OwnedSkill } from '../../SkillLoadout';
import { applyOnHitStatus, type OnHitStatusContext } from '../onHitStatus';
import type { SkillKindBehaviour, SkillModuleHooks } from '../skillKind';
import { LineSequences } from './LineSequences';
import { LineLooks, type LineLookSpec } from './LineLooks';

/** `LineLookSpec` with writable fields: the one spec object this module refills per thrust. */
type MutableLookSpec = { -readonly [Field in keyof LineLookSpec]: LineLookSpec[Field] };

/**
 * The line kind (Pierce, Sonic Wave, Phantom Thrust): each owned line skill, when its cooldown is
 * ready and an enemy is within its length, casts. A cast has `lineTargets` lines (line k aims at
 * the k-th nearest enemy within the length, directions fixed at the cast) and `count` thrusts,
 * `LINE_THRUST_GAP_MS` apart: the first lands on the cast frame, thrust n on the first frame at or
 * after cast time + n x gap. Each thrust collects the enemies on every line from the player's
 * current position along the cast directions and hits each once (an enemy on two lines belongs to
 * the first), for full damage, then the push or pull along its line and the on-hit status roll.
 * A skill does not cast again while its thrusts are pending; pending thrusts are dropped when the
 * run ends or when a line skill is added or removed (slots move). The looks are in `LineLooks`.
 */
export class LineThruster implements SkillKindBehaviour {
  /** Casts this run by all line skills together (the module is rebuilt per run). */
  firedCount = 0;
  /** Enemy hits this run (one per enemy per thrust). */
  hitCount = 0;
  /** Status rolls drawn this run (one per enemy hit once a skill's status level is reached). */
  rolls = 0;
  readonly looks: LineLooks;

  /** Pending thrust sequences and line directions, per line slot. */
  private readonly sequences = new LineSequences();
  /** Enemy-list index of each line's target while picking, refilled per cast. */
  private readonly targetIndices: number[] = new Array<number>(MAX_LINE_TARGETS).fill(-1);
  /** `collectOnLine` output for one line, sized to the enemy pool. */
  private readonly lineBuffer: number[];
  /** Enemies hit by this thrust in the order found, sized to the enemy pool. */
  private readonly hitBuffer: number[];
  /** Per enemy-list index: the line that found it this thrust, -1 otherwise (reset after each thrust). */
  private readonly foundByLine: Int8Array;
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
    private readonly lookFlags: HitLookFlags,
  ) {
    const application: StatusApplication = { durationMs: 0, strength: 0, sourceX: 0, sourceY: 0 };
    this.statusContext = { hooks, application, player, result: { rolled: false, outcome: null } };
    const poolSize = enemies.members().length;
    this.lineBuffer = new Array<number>(poolSize).fill(0);
    this.hitBuffer = new Array<number>(poolSize).fill(0);
    this.foundByLine = new Int8Array(poolSize).fill(-1);
    this.looks = new LineLooks(scene, player);
  }

  updateBeforePhysics(): void {
    // Thrusts land after physics (see updateAfterPhysics).
  }

  /**
   * Runs every owned line skill in the order taken: lands the due thrusts of a pending sequence,
   * otherwise casts when ready. Stops (and drops pending thrusts) once the run has ended. No allocation.
   */
  updateAfterPhysics(skills: readonly OwnedSkill[], tickedFrames: number, nowMs: number): void {
    let slot = 0;
    for (let i = 0; i < skills.length; i++) {
      const skill = skills[i]!;
      if (skill.def.kind !== 'line') continue;
      if (this.hooks.isRunEnded()) {
        this.sequences.dropAll();
        return;
      }
      if (this.sequences.isActive(slot)) {
        this.landDueThrusts(slot, skill, nowMs);
      } else if (
        tickedFrames > 0 &&
        isSkillEnabled(skill.def.id) &&
        skill.cooldown.isReady(nowMs)
      ) {
        this.tryCast(slot, skill, nowMs);
      }
      slot++;
    }
    this.looks.update(nowMs);
  }

  onSkillAdded(): void {
    // Slots follow the loadout order, so a new line skill can shift them: drop pending thrusts.
    this.sequences.dropAll();
  }

  onSkillRemoved(): void {
    // An evolution replaces a line skill and moves the slots: drop pending thrusts.
    this.sequences.dropAll();
  }

  onSkillLevelChanged(): void {
    // Length, width and damage are read from the skill's stats on every thrust.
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
   * One cast: picks the line targets; with none within the length the cooldown stays ready. Else
   * fires the cooldown, stores the line directions, starts the sequence and lands thrust 1 now.
   */
  private tryCast(slot: number, skill: OwnedSkill, nowMs: number): void {
    const members = this.enemies.members();
    const lineCount = this.pickTargets(slot, skill, members);
    if (lineCount === 0) return;
    skill.cooldown.tryFire(nowMs);
    this.firedCount++;
    this.hooks.onCast(skill.def, nowMs);
    this.sequences.start(slot, nowMs, skill.stats.count, lineCount);
    this.landDueThrusts(slot, skill, nowMs);
  }

  /** Lands every thrust of the slot's sequence that is due at `nowMs`; ends the sequence after the last. */
  private landDueThrusts(slot: number, skill: OwnedSkill, nowMs: number): void {
    const due = this.sequences.dueAt(slot, LINE_THRUST_GAP_MS, nowMs);
    for (let n = 0; n < due && !this.hooks.isRunEnded(); n++) {
      this.landThrust(slot, skill, nowMs);
      this.sequences.markLanded(slot);
    }
  }

  /**
   * One thrust: collects the enemies on every line from the player's current position, starts one
   * look per line, then damages them (all hits are collected before any damage).
   */
  private landThrust(slot: number, skill: OwnedSkill, nowMs: number): void {
    const stats = skill.stats;
    const members = this.enemies.members();
    const lineCount = this.sequences.lineCount(slot);
    const hitTotal = this.collectHits(slot, lineCount, members, stats.range, stats.area / 2);
    this.startLooks(slot, skill, nowMs);
    for (let i = 0; i < hitTotal && !this.hooks.isRunEnded(); i++) {
      const enemyIndex = this.hitBuffer[i]!;
      this.hitEnemy(
        members[enemyIndex]!,
        skill,
        slot * MAX_LINE_TARGETS + this.foundByLine[enemyIndex]!,
        nowMs,
      );
    }
    // Reset only what this thrust set (the buffer is sized to the whole pool).
    for (let i = 0; i < hitTotal; i++) this.foundByLine[this.hitBuffer[i]!] = -1;
  }

  /**
   * Fills the slot's line directions: line k aims at the k-th nearest active enemy within the
   * length. Stops at the first line with no target. Returns the line count (0 = nothing in reach).
   */
  private pickTargets(slot: number, skill: OwnedSkill, members: readonly Enemy[]): number {
    const stats = skill.stats;
    const wantedLines = Math.min(skill.def.lineTargets ?? 1, MAX_LINE_TARGETS);
    let lines = 0;
    for (let k = 0; k < wantedLines; k++) {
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
      this.sequences.setDirection(
        slot,
        k,
        distance === 0 ? 1 : dx / distance,
        distance === 0 ? 0 : dy / distance,
      );
      lines++;
    }
    return lines;
  }

  /**
   * Collects into `hitBuffer` every enemy on any of the slot's lines, each once (the first line
   * wins) and marks it in `foundByLine`. Returns how many.
   */
  private collectHits(
    slot: number,
    lineCount: number,
    members: readonly Enemy[],
    length: number,
    halfWidth: number,
  ): number {
    const end = this.lineEndPoint;
    let hits = 0;
    for (let k = 0; k < lineCount; k++) {
      this.endOfLine(slot * MAX_LINE_TARGETS + k, length, end);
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
        if (this.foundByLine[enemyIndex]! >= 0) continue;
        this.foundByLine[enemyIndex] = k;
        this.hitBuffer[hits] = enemyIndex;
        hits++;
      }
    }
    return hits;
  }

  /** Writes the far end of a line (the player's centre plus the unit direction times `length`). */
  private endOfLine(lineSlot: number, length: number, out: LinePoint): void {
    lineEnd(
      this.player.x,
      this.player.y,
      this.player.x + this.sequences.directionX(lineSlot),
      this.player.y + this.sequences.directionY(lineSlot),
      length,
      out,
    );
  }

  /** Starts one look per line for the thrust about to land, from the player to the end of the line. */
  private startLooks(slot: number, skill: OwnedSkill, nowMs: number): void {
    const lineCount = this.sequences.lineCount(slot);
    const thrustIndex = this.sequences.thrustsDone(slot);
    const end = this.lineEndPoint;
    for (let k = 0; k < lineCount; k++) {
      const lineSlot = slot * MAX_LINE_TARGETS + k;
      this.endOfLine(lineSlot, skill.stats.range, end);
      const spec = this.lookSpec;
      spec.isWave = skill.def.look === 'wave';
      spec.isPhantom = skill.def.look === 'phantom';
      // Only the plain spear streak (Pierce) takes Enchant Blade's violet; the wave and Phantom Thrust keep theirs.
      spec.color =
        skill.def.look === 'plain'
          ? spearLookTint(skill.def.color, this.lookFlags)
          : skill.def.color;
      spec.fromX = this.player.x;
      spec.fromY = this.player.y;
      spec.toX = end.x;
      spec.toY = end.y;
      spec.angleDeg =
        (Math.atan2(this.sequences.directionY(lineSlot), this.sequences.directionX(lineSlot)) *
          180) /
        Math.PI;
      spec.widthPx = skill.stats.area;
      this.looks.start(slot, k, thrustIndex, nowMs, spec);
    }
  }

  /**
   * Damage, then the push or pull along the line, then the on-hit status of one enemy. The status
   * roll is drawn (and counted) even when the hit killed the enemy, so the `combat` sequence
   * depends only on hit order. `lineSlot` indexes the stored direction (`slot * MAX_LINE_TARGETS + line`).
   */
  private hitEnemy(enemy: Enemy, skill: OwnedSkill, lineSlot: number, nowMs: number): void {
    this.hooks.hitEnemy(enemy, skill.stats.damage, skill.def.id);
    if (this.hooks.isRunEnded()) return;
    this.hitCount++;
    if (skill.def.knockbackPx > 0) {
      this.pushAlongThrust(enemy, skill.def.knockbackPx, lineSlot, 1);
    }
    if (skill.def.pullToPx !== null) {
      // Thrust 1 pulls whatever the enemy is doing (overriding any push); a later thrust of the
      // same cast leaves an enemy still being pulled alone, so the pulls never overshoot.
      const slot = Math.floor(lineSlot / MAX_LINE_TARGETS);
      const isLaterThrust = this.sequences.thrustsDone(slot) > 0;
      if (!(isLaterThrust && enemy.statuses.isPushed(nowMs))) {
        this.pullAlongThrust(enemy, skill.def.pullToPx, lineSlot);
      }
    }
    if (applyOnHitStatus(enemy, skill, this.statusContext).rolled) this.rolls++;
  }

  /**
   * Pulls `enemy` along the thrust toward the player until it is `pullToPx` from the player
   * (measured along the thrust), never outward: an enemy already that close stays put.
   */
  private pullAlongThrust(enemy: Enemy, pullToPx: number, lineSlot: number): void {
    const alongPx =
      (enemy.x - this.player.x) * this.sequences.directionX(lineSlot) +
      (enemy.y - this.player.y) * this.sequences.directionY(lineSlot);
    const distancePx = pullDistance(alongPx, pullToPx);
    // A 0 px knockback would still stall the enemy and cancel a push in progress.
    if (distancePx > 0) this.pushAlongThrust(enemy, distancePx, lineSlot, -1);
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
    lineSlot: number,
    direction: 1 | -1,
  ): void {
    const application = this.statusContext.application;
    application.durationMs = 0;
    application.strength = distancePx;
    application.sourceX = enemy.x - this.sequences.directionX(lineSlot) * direction;
    application.sourceY = enemy.y - this.sequences.directionY(lineSlot) * direction;
    // Direction -1 is Phantom Thrust's pull: STR's knockback bonus scales pushes only.
    if (direction === 1) this.hooks.applyStatus(enemy, 'knockback', application);
    else this.hooks.pullEnemy(enemy, application);
  }
}
