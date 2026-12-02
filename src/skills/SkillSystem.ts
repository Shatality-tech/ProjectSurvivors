import type Phaser from 'phaser';
import type { SkillDef, SkillId } from '../data/skills';
import type { Enemy } from '../enemies/Enemy';
import type { EnemySystem } from '../enemies/EnemySystem';
import type { Player } from '../player/Player';
import { CastLooks } from './CastLooks';
import { SelfBuffs } from './kinds/buff/SelfBuffs';
import { BoomerangThrower } from './kinds/bounce/BoomerangThrower';
import { ConeSweeper } from './kinds/cone/ConeSweeper';
import { LineThruster } from './kinds/line/LineThruster';
import { CounterProcs } from './kinds/proc/CounterProcs';
import { StrikeHitter } from './kinds/strike/StrikeHitter';
import { NovaEmitter } from './kinds/nova/NovaEmitter';
import { OrbitBlades } from './kinds/orbit/OrbitBlades';
import type { Projectile } from './kinds/projectile/Projectile';
import { ProjectileLauncher } from './kinds/projectile/ProjectileLauncher';
import type { SkillHooks, SkillKindBehaviour } from './kinds/skillKind';
import type { SkillStats } from './rules/skillStats';
import type { SkillKind } from './rules/skillTypes';
import { SkillLoadout } from './SkillLoadout';
import { TimedBonuses } from './TimedBonuses';

/**
 * The order the kind modules run in each frame. Orbit before nova before strike: a kill of the boss ends
 * the run before any later kind acts that frame, and a nova's Provoke or fire bonus is in place before
 * a strike lands. Line, cone, bounce and proc come last, in the order they were added, so the modules
 * that existed before them keep their order (seeded Wizard runs unchanged). Every kind must be
 * listed (checked at construction).
 */
const KIND_ORDER: readonly SkillKind[] = [
  'projectile',
  'orbit',
  'nova',
  'strike',
  'buff',
  'line',
  'cone',
  'bounce',
  'proc',
];

/**
 * All of the player's skills for one run: the loadout (what is owned, at which level and with
 * which stats) and one behaviour module per skill kind. Calls the modules in `KIND_ORDER` each
 * frame; modules dispatch on skill kind, never on id.
 */
export class SkillSystem {
  readonly loadout: SkillLoadout;
  readonly projectiles: ProjectileLauncher;
  readonly orbit: OrbitBlades;
  readonly nova: NovaEmitter;
  readonly strike: StrikeHitter;
  readonly buff: SelfBuffs;
  readonly line: LineThruster;
  readonly cone: ConeSweeper;
  readonly bounce: BoomerangThrower;
  readonly proc: CounterProcs;
  /** Damage bonuses granted by a skill's casts (Magnum Break's fire bonus) and their glow. */
  readonly timedBonuses: TimedBonuses;
  /** The casting circle and skill call-out looks every cast reports to. */
  readonly castLooks: CastLooks;
  /** The module for each kind; the type makes a kind without a module a compile error. */
  private readonly behaviours: Readonly<Record<SkillKind, SkillKindBehaviour>>;

  constructor(
    scene: Phaser.Scene,
    player: Player,
    enemies: EnemySystem,
    projectilePoolSize: number,
    hooks: SkillHooks,
  ) {
    // Creation order fixes the pool registration order; every kind is preallocated per run,
    // whether or not one of its skills is taken.
    this.timedBonuses = new TimedBonuses(scene, player, (on) => this.loadout.setBoosted(on));
    // Built once; forwards lazily because `castLooks` is created after the modules that call it.
    const onCast = (def: SkillDef, nowMs: number): void => this.castLooks.onCast(def, nowMs);
    this.projectiles = new ProjectileLauncher(scene, player, enemies, {
      poolSize: projectilePoolSize,
      onCast,
    });
    this.orbit = new OrbitBlades(scene, player, enemies, hooks.hitEnemy, hooks.isRunEnded);
    this.nova = new NovaEmitter(scene, player, enemies, hooks, (skill, nowMs) => {
      this.timedBonuses.start(skill, nowMs);
      onCast(skill.def, nowMs);
    });
    // Built once; forwards lazily because the bounce module is created after the strike module.
    const freeThrower = {
      throwFree: (def: SkillDef, stats: SkillStats, targetX: number, targetY: number): boolean =>
        this.bounce.throwFree(def, stats, targetX, targetY),
    };
    this.strike = new StrikeHitter(scene, player, enemies, { ...hooks, onCast, freeThrower });
    this.buff = new SelfBuffs(scene, player, onCast);
    this.line = new LineThruster(scene, player, enemies, { ...hooks, onCast });
    this.cone = new ConeSweeper(scene, player, enemies, { ...hooks, onCast });
    this.bounce = new BoomerangThrower(scene, player, enemies, { ...hooks, onCast });
    this.proc = new CounterProcs(scene, player, hooks);
    this.castLooks = new CastLooks(scene, player, () => this.buff.visibleIconTopY());
    this.behaviours = {
      projectile: this.projectiles,
      orbit: this.orbit,
      nova: this.nova,
      strike: this.strike,
      buff: this.buff,
      line: this.line,
      cone: this.cone,
      bounce: this.bounce,
      proc: this.proc,
    };
    const listed = new Set(KIND_ORDER);
    const kinds = Object.keys(this.behaviours) as SkillKind[];
    if (listed.size !== KIND_ORDER.length || !kinds.every((kind) => listed.has(kind))) {
      throw new Error('KIND_ORDER must list every skill kind exactly once');
    }
    this.loadout = new SkillLoadout(
      (def) => {
        this.behaviours[def.kind].onSkillAdded(def);
        this.timedBonuses.onSkillAdded(def);
        this.castLooks.onSkillAdded(def);
      },
      (skill) => this.behaviours[skill.def.kind].onSkillLevelChanged(skill),
      (base, evolved) => {
        // An evolution shifts the kind modules' slots (n-th skill of the kind): hide the looks of
        // both kinds, the level-up pause hides the cut.
        this.behaviours[base.kind].hideEffects();
        this.behaviours[evolved.kind].hideEffects();
      },
    );
    this.loadout.addSkill(player.character.startingSkill);
  }

  /**
   * Adds the pools of the newer kinds and the cast looks to the pool registry. Called by the scene
   * after every other pool exists, so they come last and the order of the earlier pools never changes.
   */
  registerPools(): void {
    this.strike.registerPools();
    this.cone.registerPools();
    this.bounce.registerPools();
    this.proc.registerPools();
    this.strike.registerEvolutionPools();
    // The cast circle and call-out stay the last two pools (slice 18 asserts it).
    this.castLooks.registerPools();
  }

  /** Runs on PRE_UPDATE after EnemySystem.update (`nowMs` is run-clock time): projectiles fire. */
  update(nowMs: number): void {
    const skills = this.loadout.skills;
    for (let i = 0; i < KIND_ORDER.length; i++) {
      this.behaviours[KIND_ORDER[i]!].updateBeforePhysics(skills, nowMs);
    }
  }

  /**
   * Runs from GameScene.update() after physics: timed bonuses that ran out end first, then orbit
   * blades move and hit, novas fire, strikes land and buff auras follow the player, then the cast
   * looks follow the player.
   * `tickedFrames` = run-clock frames that just ticked.
   */
  updateAfterPhysics(tickedFrames: number, nowMs: number): void {
    this.timedBonuses.update(nowMs);
    const skills = this.loadout.skills;
    for (let i = 0; i < KIND_ORDER.length; i++) {
      this.behaviours[KIND_ORDER[i]!].updateAfterPhysics(skills, tickedFrames, nowMs);
    }
    this.castLooks.update(nowMs);
  }

  /**
   * A contact hit is about to land on the player at `nowMs` (run-clock ms): starts the buff
   * skills that are ready and returns the factor their effect puts on the hit (1 = none).
   */
  onContactHit(nowMs: number): number {
    return this.buff.onContactHit(this.loadout.skills, nowMs);
  }

  /**
   * An enemy's contact hit is about to land on the player at `nowMs` (run-clock ms), after the
   * hit-window check: lets the proc skills (Counter Attack) block it. Returns true if blocked.
   */
  onContactAttempt(enemy: Enemy, nowMs: number): boolean {
    return this.proc.tryBlock(this.loadout.skills, enemy, nowMs);
  }

  /**
   * Fires one projectile of owned projectile skill `id` from (fromX, fromY) toward (toX, toY),
   * ignoring cooldown and the enabled flag (used by the bench). Returns it, or null if the pool is
   * full. Error if the skill is not owned or is not a projectile skill.
   */
  fireAt(id: SkillId, fromX: number, fromY: number, toX: number, toY: number): Projectile | null {
    return this.projectiles.fireAt(this.loadout.require(id), fromX, fromY, toX, toY);
  }

  /** Called when the run ends, so fading effects (nova rings, glows) do not stay frozen on screen. */
  hideEffects(): void {
    for (let i = 0; i < KIND_ORDER.length; i++) this.behaviours[KIND_ORDER[i]!].hideEffects();
    this.timedBonuses.hideEffects();
    this.castLooks.hideEffects();
  }

  /** Called on scene shutdown. Blades, rings and glows are plain objects that need destroying. */
  destroy(): void {
    for (let i = 0; i < KIND_ORDER.length; i++) this.behaviours[KIND_ORDER[i]!].destroy();
    this.timedBonuses.destroy();
    this.castLooks.destroy();
  }
}
