import type Phaser from 'phaser';
import type { SkillId } from '../data/skills';
import type { EnemySystem } from '../enemies/EnemySystem';
import type { Player } from '../player/Player';
import { StrikeHitter } from './kinds/strike/StrikeHitter';
import { NovaEmitter } from './kinds/nova/NovaEmitter';
import { OrbitBlades } from './kinds/orbit/OrbitBlades';
import type { Projectile } from './kinds/projectile/Projectile';
import { ProjectileLauncher } from './kinds/projectile/ProjectileLauncher';
import type { SkillHooks, SkillKindBehaviour } from './kinds/skillKind';
import type { SkillKind } from './rules/skillTypes';
import { SkillLoadout } from './SkillLoadout';

/**
 * The order the kind modules run in each frame. Orbit before nova before strike: a kill of the boss ends
 * the run before any later kind acts that frame. Every kind must be listed (checked at construction).
 */
const KIND_ORDER: readonly SkillKind[] = ['projectile', 'orbit', 'nova', 'strike'];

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
    this.projectiles = new ProjectileLauncher(scene, player, enemies, projectilePoolSize);
    this.orbit = new OrbitBlades(scene, player, enemies, hooks.hitEnemy, hooks.isRunEnded);
    this.nova = new NovaEmitter(scene, player, enemies, hooks.hitEnemy, hooks.isRunEnded);
    this.strike = new StrikeHitter(scene, player, enemies, hooks);
    this.behaviours = {
      projectile: this.projectiles,
      orbit: this.orbit,
      nova: this.nova,
      strike: this.strike,
    };
    const listed = new Set(KIND_ORDER);
    const kinds = Object.keys(this.behaviours) as SkillKind[];
    if (listed.size !== KIND_ORDER.length || !kinds.every((kind) => listed.has(kind))) {
      throw new Error('KIND_ORDER must list every skill kind exactly once');
    }
    this.loadout = new SkillLoadout((def) => this.behaviours[def.kind].onSkillAdded(def));
    this.loadout.addSkill(player.character.startingSkill);
  }

  /** Runs on PRE_UPDATE after EnemySystem.update (`nowMs` is run-clock time): projectiles fire. */
  update(nowMs: number): void {
    const skills = this.loadout.skills;
    for (let i = 0; i < KIND_ORDER.length; i++) {
      this.behaviours[KIND_ORDER[i]!].updateBeforePhysics(skills, nowMs);
    }
  }

  /**
   * Runs from GameScene.update() after physics: orbit blades move and hit, then novas fire, then strikes.
   * `tickedFrames` = run-clock frames that just ticked.
   */
  updateAfterPhysics(tickedFrames: number, nowMs: number): void {
    const skills = this.loadout.skills;
    for (let i = 0; i < KIND_ORDER.length; i++) {
      this.behaviours[KIND_ORDER[i]!].updateAfterPhysics(skills, tickedFrames, nowMs);
    }
  }

  /**
   * Fires one projectile of owned projectile skill `id` from (fromX, fromY) toward (toX, toY),
   * ignoring cooldown and the enabled flag (used by the bench). Returns it, or null if the pool is
   * full. Error if the skill is not owned or is not a projectile skill.
   */
  fireAt(id: SkillId, fromX: number, fromY: number, toX: number, toY: number): Projectile | null {
    return this.projectiles.fireAt(this.loadout.require(id), fromX, fromY, toX, toY);
  }

  /** Called when the run ends, so fading effects (nova rings) do not stay frozen on screen. */
  hideEffects(): void {
    for (let i = 0; i < KIND_ORDER.length; i++) this.behaviours[KIND_ORDER[i]!].hideEffects();
  }

  /** Called on scene shutdown. Blades and rings are plain objects that need destroying. */
  destroy(): void {
    for (let i = 0; i < KIND_ORDER.length; i++) this.behaviours[KIND_ORDER[i]!].destroy();
  }
}
