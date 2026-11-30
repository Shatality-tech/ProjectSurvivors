import type Phaser from 'phaser';
import type { SkillId } from '../data/skills';
import type { Enemy } from '../enemies/Enemy';
import type { EnemySystem } from '../enemies/EnemySystem';
import type { Player } from '../player/Player';
import { isSkillEnabled } from '../run/runOverrides';
import { ProjectileLauncher } from './kinds/projectile/ProjectileLauncher';
import { OrbitBlades } from './kinds/orbit/OrbitBlades';
import type { Projectile } from './kinds/projectile/Projectile';
import { NovaEmitter } from './kinds/nova/NovaEmitter';
import { SkillLoadout } from './SkillLoadout';

/**
 * All of the player's skills for one run: the loadout (what is owned, at which level and with
 * which stats) and the three skill kinds that act on the world. Runs them in a fixed order each
 * frame and dispatches on skill kind, never on id.
 */
export class SkillSystem {
  readonly loadout: SkillLoadout;
  readonly projectiles: ProjectileLauncher;
  readonly orbit: OrbitBlades;
  readonly nova: NovaEmitter;

  constructor(
    scene: Phaser.Scene,
    player: Player,
    enemies: EnemySystem,
    projectilePoolSize: number,
    hitEnemy: (enemy: Enemy, damage: number) => void,
    private readonly isRunEnded: () => boolean,
  ) {
    // Creation order fixes the pool registration order; every skill is preallocated per run,
    // whether or not it is taken.
    this.projectiles = new ProjectileLauncher(scene, player, enemies, projectilePoolSize);
    this.orbit = new OrbitBlades(scene, player, enemies, hitEnemy, isRunEnded);
    this.nova = new NovaEmitter(scene, player, enemies, hitEnemy, isRunEnded);
    this.loadout = new SkillLoadout((def) => {
      if (def.kind === 'orbit') this.orbit.activate();
    });
    this.loadout.addSkill(player.character.startingSkill);
  }

  /**
   * Runs on PRE_UPDATE after EnemySystem.update (`nowMs` is run-clock time): releases projectiles
   * past their range, then lets each enabled projectile skill fire.
   */
  update(nowMs: number): void {
    this.projectiles.releaseOutOfRange();
    const skills = this.loadout.skills;
    for (let i = 0; i < skills.length; i++) {
      const skill = skills[i]!;
      if (skill.def.kind !== 'projectile' || !isSkillEnabled(skill.def.id)) continue;
      this.projectiles.fireIfReady(skill, nowMs);
    }
  }

  /**
   * Runs from GameScene.update() after physics: moves the orbit blades and resolves orbit and nova
   * hits. `tickedFrames` = run-clock frames that just ticked. orbit goes before nova; once the run
   * has ended (an orbit kill of the boss) the nova does nothing.
   */
  updateAreaSkills(tickedFrames: number, nowMs: number): void {
    const skills = this.loadout.skills;
    let orbitOwned = false;
    for (let i = 0; i < skills.length; i++) {
      const skill = skills[i]!;
      if (skill.def.kind === 'orbit') {
        orbitOwned = true;
        this.orbit.update(skill.stats, tickedFrames, nowMs, isSkillEnabled(skill.def.id));
      }
    }
    if (!orbitOwned) this.orbit.hideAll();
    for (let i = 0; i < skills.length; i++) {
      const skill = skills[i]!;
      if (skill.def.kind === 'nova' && !this.isRunEnded()) {
        this.nova.update(
          skill.stats,
          skill.cooldown,
          tickedFrames,
          nowMs,
          isSkillEnabled(skill.def.id),
        );
      }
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

  /** Hides the nova ring (called when the run ends so a fading ring does not stay frozen). */
  hideEffects(): void {
    this.nova.hideRing();
  }

  /** Called on scene shutdown. The blades and the ring are plain objects that need destroying. */
  destroy(): void {
    this.projectiles.destroy();
    this.orbit.destroy();
    this.nova.destroy();
  }
}
