import { MAX_LAUNCH_TARGETS } from '../../../data/skills';
import { STATUS_TUNING } from '../../../data/statuses';
import type { Enemy } from '../../../enemies/Enemy';
import type { EnemySystem } from '../../../enemies/EnemySystem';
import type { StatusApplication } from '../../../enemies/rules/statusTypes';
import type { Player } from '../../../player/Player';
import { launchPathEnd, mergePathHits } from '../../rules/launch';
import { collectOnLine, type LinePoint } from '../../rules/line';
import { findNearestInRange } from '../../rules/targeting';
import type { OwnedSkill } from '../../SkillLoadout';
import type { SkillHooks } from '../skillKind';
import type { LandingBlasts } from './LandingBlasts';

/**
 * The launch half of the strike kind (Bowling Bash). `plan` picks up to `count` nearest enemies in
 * reach and collects every enemy on each target's launch path, all before any damage. `execute`
 * then damages every target, then every path enemy, launches each target that survived and pushes
 * each path enemy that survived along its own path. A target on another target's path keeps its
 * own launch, an enemy on two paths is taken once (the first path wins), so every enemy is hit
 * at most once per cast. Paths are resolved at once from the positions at cast time.
 */
export class StrikeLaunch {
  /** Enemies launched this run (a target the cast killed is not launched). */
  launchedCount = 0;
  /**
   * Planned path length (px, after STR's push scale and a boss's resistance) of the last launch
   * the latest cast carried out, or null before the first. Read by the test state.
   */
  lastLaunchPathPx: number | null = null;
  /** Enemy-list index of each launched target, refilled per cast. */
  private readonly targetIndices: number[] = new Array<number>(MAX_LAUNCH_TARGETS).fill(-1);
  /** `collectOnLine` output per path (the target included), sized to the enemy pool. */
  private readonly pathBuffers: number[][] = [];
  private readonly pathCounts: number[] = new Array<number>(MAX_LAUNCH_TARGETS).fill(0);
  /** Unit direction of each path (player to target), the push direction of its enemies. */
  private readonly pathDirX = new Float64Array(MAX_LAUNCH_TARGETS);
  private readonly pathDirY = new Float64Array(MAX_LAUNCH_TARGETS);
  /** Where each path starts (the target's position at cast) and how long it is, px. */
  private readonly pathStartX = new Float64Array(MAX_LAUNCH_TARGETS);
  private readonly pathStartY = new Float64Array(MAX_LAUNCH_TARGETS);
  private readonly pathLengthPx = new Float64Array(MAX_LAUNCH_TARGETS);
  private readonly pathTargetRadius = new Float64Array(MAX_LAUNCH_TARGETS);
  /** Enemies on the paths once merged (targets excluded), sized to the enemy pool. */
  private readonly pathEnemies: number[];
  /** Per enemy-list index: the id of the last cast that took it (never cleared). */
  private readonly castStamps: Uint32Array;
  private castId = 0;
  private plannedTargets = 0;
  private plannedPathEnemies = 0;
  private readonly pathEnd: LinePoint = { x: 0, y: 0 };
  private readonly application: StatusApplication = {
    durationMs: 0,
    strength: 0,
    sourceX: 0,
    sourceY: 0,
  };

  constructor(
    private readonly player: Player,
    private readonly enemies: EnemySystem,
    private readonly hooks: SkillHooks,
    private readonly landings: LandingBlasts,
  ) {
    const poolSize = enemies.members().length;
    for (let path = 0; path < MAX_LAUNCH_TARGETS; path++) {
      this.pathBuffers.push(new Array<number>(poolSize).fill(0));
    }
    this.pathEnemies = new Array<number>(poolSize).fill(0);
    this.castStamps = new Uint32Array(poolSize);
  }

  /** Number of paths (launched targets) of the planned cast. */
  get pathCount(): number {
    return this.plannedTargets;
  }

  /** Start x of planned path `path` (the target's position at cast), px. */
  startXOf(path: number): number {
    return this.pathStartX[path]!;
  }

  startYOf(path: number): number {
    return this.pathStartY[path]!;
  }

  /** Length in px of planned path `path` (a boss target's is shortened). */
  lengthOf(path: number): number {
    return this.pathLengthPx[path]!;
  }

  /** Radius in px of planned path `path`'s target (the trail is drawn as wide as the target). */
  targetRadiusOf(path: number): number {
    return this.pathTargetRadius[path]!;
  }

  /** Direction in degrees of planned path `path`. */
  angleDegOf(path: number): number {
    return (Math.atan2(this.pathDirY[path]!, this.pathDirX[path]!) * 180) / Math.PI;
  }

  /**
   * Picks the targets and collects every path for `skill`, without any damage. Returns the number
   * of targets (0 = nothing in reach, so no cast).
   */
  plan(skill: OwnedSkill): number {
    const stats = skill.stats;
    const members = this.enemies.members();
    const player = this.player;
    let targets = 0;
    for (let k = 0; k < stats.count && k < MAX_LAUNCH_TARGETS; k++) {
      const index = findNearestInRange(
        player.x,
        player.y,
        members,
        stats.range,
        this.targetIndices,
        k,
      );
      if (index < 0) break;
      this.targetIndices[k] = index;
      targets++;
    }
    this.plannedTargets = targets;
    for (let k = 0; k < targets; k++) this.collectPath(k, members[this.targetIndices[k]!]!, skill);
    this.castId++;
    this.plannedPathEnemies = mergePathHits(
      this.pathBuffers,
      this.pathCounts,
      targets,
      this.targetIndices,
      this.castStamps,
      this.castId,
      this.pathEnemies,
    );
    return targets;
  }

  /** The launched enemy of planned path `path` (read it before `execute`: a kill releases it). */
  targetOf(path: number): Enemy {
    return this.enemies.members()[this.targetIndices[path]!]!;
  }

  /**
   * Carries out the planned cast: damage to every target, then to every path enemy, then the
   * launches and the path pushes of whoever is still standing. Stops once the run has ended.
   */
  execute(skill: OwnedSkill, nowMs: number): void {
    const members = this.enemies.members();
    const damage = skill.stats.damage;
    for (let k = 0; k < this.plannedTargets && !this.hooks.isRunEnded(); k++) {
      this.hooks.hitEnemy(members[this.targetIndices[k]!]!, damage, skill.def.id);
    }
    for (let i = 0; i < this.plannedPathEnemies && !this.hooks.isRunEnded(); i++) {
      this.hooks.hitEnemy(members[this.pathEnemies[i]!]!, damage, skill.def.id);
    }
    if (this.hooks.isRunEnded()) return;
    if (this.plannedTargets > 0) {
      this.lastLaunchPathPx = this.pathLengthPx[this.plannedTargets - 1]!;
    }
    for (let k = 0; k < this.plannedTargets; k++) {
      this.launch(members[this.targetIndices[k]!]!, skill.launchDistancePx);
    }
    this.trackLandings(skill, damage, nowMs);
    const pushPx = skill.def.launch!.pathPushPx;
    for (let i = 0; i < this.plannedPathEnemies; i++) {
      const enemyIndex = this.pathEnemies[i]!;
      this.pushAlongPath(members[enemyIndex]!, pushPx, this.pathOf(enemyIndex));
    }
  }

  /**
   * Hands every target of a skill with a landing blast (Storm Blast) to `LandingBlasts`, after the
   * launches: a survivor blasts when its push ends, a target the cast killed at once where it stood.
   */
  private trackLandings(skill: OwnedSkill, hitDamage: number, nowMs: number): void {
    const blast = skill.def.launch!.landingBlast;
    if (blast === null) return;
    const members = this.enemies.members();
    for (let k = 0; k < this.plannedTargets && !this.hooks.isRunEnded(); k++) {
      const index = this.targetIndices[k]!;
      this.landings.track(
        members[index]!,
        index,
        this.pathStartX[k]!,
        this.pathStartY[k]!,
        blast,
        hitDamage,
        nowMs,
        skill.def.id,
      );
    }
  }

  /** Stores path `k`: where it starts, its direction and length, and the enemies on it. */
  private collectPath(k: number, target: Enemy, skill: OwnedSkill): void {
    const player = this.player;
    const dx = target.x - player.x;
    const dy = target.y - player.y;
    const distance = Math.hypot(dx, dy);
    // A target exactly on the player is launched to the right (as `launchPathEnd` does).
    this.pathDirX[k] = distance === 0 ? 1 : dx / distance;
    this.pathDirY[k] = distance === 0 ? 0 : dy / distance;
    this.pathStartX[k] = target.x;
    this.pathStartY[k] = target.y;
    this.pathTargetRadius[k] = target.def.radius;
    // The boss is launched a fraction as far (its knockback resistance), so its path is too.
    const isBoss = target === this.enemies.boss;
    const scale = isBoss ? STATUS_TUNING.defs.knockback.boss.strengthScale : 1;
    // STR's push scale applies to the launch itself (through the hooks), so it applies to the path.
    this.pathLengthPx[k] = skill.launchDistancePx * this.hooks.pushScale() * scale;
    launchPathEnd(target.x, target.y, player.x, player.y, this.pathLengthPx[k], this.pathEnd);
    this.pathCounts[k] = collectOnLine(
      target.x,
      target.y,
      this.pathEnd.x,
      this.pathEnd.y,
      target.def.radius,
      this.enemies.members(),
      this.pathBuffers[k]!,
    );
  }

  /** The first path that lists `enemyIndex` (the one `mergePathHits` gave it to). */
  private pathOf(enemyIndex: number): number {
    for (let path = 0; path < this.plannedTargets; path++) {
      const buffer = this.pathBuffers[path]!;
      for (let i = 0; i < this.pathCounts[path]!; i++) {
        if (buffer[i] === enemyIndex) return path;
      }
    }
    return 0;
  }

  /**
   * Launches `target` `distancePx` away from the player through the knockback status. The
   * unscaled distance is passed: the status applies a boss's resistance itself.
   */
  private launch(target: Enemy, distancePx: number): void {
    if (!target.active) return;
    const application = this.application;
    application.durationMs = 0;
    application.strength = distancePx;
    application.sourceX = this.player.x;
    application.sourceY = this.player.y;
    // A launched target flies through the other enemies like a bowling ball.
    if (this.hooks.applyStatus(target, 'knockback', application) === 'applied') {
      target.passesThrough = true;
      this.launchedCount++;
    }
  }

  /**
   * Pushes `enemy` `distancePx` along path `path`. The knockback status pushes away from a source
   * point, so the source is the enemy's position moved back by the unit path direction: the push
   * is exactly along the path, also for an enemy beside its line.
   */
  private pushAlongPath(enemy: Enemy, distancePx: number, path: number): void {
    if (!enemy.active) return;
    const application = this.application;
    application.durationMs = 0;
    application.strength = distancePx;
    application.sourceX = enemy.x - this.pathDirX[path]!;
    application.sourceY = enemy.y - this.pathDirY[path]!;
    this.hooks.applyStatus(enemy, 'knockback', application);
  }
}
