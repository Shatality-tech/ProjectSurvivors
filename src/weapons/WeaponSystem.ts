import type Phaser from 'phaser';
import { STARTING_WEAPON, type WeaponId } from '../data/weapons';
import type { Enemy } from '../enemies/Enemy';
import type { EnemySystem } from '../enemies/EnemySystem';
import type { Player } from '../player/Player';
import { isWeaponEnabled } from '../run/runOverrides';
import { BoltLauncher } from './BoltLauncher';
import { OrbitBlades } from './OrbitBlades';
import type { Projectile } from './Projectile';
import { PulseEmitter } from './PulseEmitter';
import { WeaponLoadout } from './WeaponLoadout';

/**
 * All of the player's weapons for one run: the loadout (what is owned, at which level and with
 * which stats) and the three weapon kinds that act on the world. Runs them in a fixed order each
 * frame and dispatches on weapon kind, never on id.
 */
export class WeaponSystem {
  readonly loadout: WeaponLoadout;
  readonly bolts: BoltLauncher;
  readonly orbit: OrbitBlades;
  readonly pulse: PulseEmitter;

  constructor(
    scene: Phaser.Scene,
    player: Player,
    enemies: EnemySystem,
    projectilePoolSize: number,
    hitEnemy: (enemy: Enemy, damage: number) => void,
    private readonly isRunEnded: () => boolean,
  ) {
    // Creation order fixes the pool registration order; every weapon is preallocated per run,
    // whether or not it is taken.
    this.bolts = new BoltLauncher(scene, player, enemies, projectilePoolSize);
    this.orbit = new OrbitBlades(scene, player, enemies, hitEnemy, isRunEnded);
    this.pulse = new PulseEmitter(scene, player, enemies, hitEnemy, isRunEnded);
    this.loadout = new WeaponLoadout((def) => {
      if (def.kind === 'orbit') this.orbit.activate();
    });
    this.loadout.addWeapon(STARTING_WEAPON);
  }

  /**
   * Runs on PRE_UPDATE after EnemySystem.update (`nowMs` is run-clock time): releases projectiles
   * past their range, then lets each enabled projectile weapon fire.
   */
  update(nowMs: number): void {
    this.bolts.releaseOutOfRange();
    const weapons = this.loadout.weapons;
    for (let i = 0; i < weapons.length; i++) {
      const weapon = weapons[i]!;
      if (weapon.def.kind !== 'projectile' || !isWeaponEnabled(weapon.def.id)) continue;
      this.bolts.fireIfReady(weapon, nowMs);
    }
  }

  /**
   * Runs from GameScene.update() after physics: moves Orbit's blades and resolves Orbit and Pulse
   * hits. `tickedFrames` = run-clock frames that just ticked. Orbit goes before Pulse; once the run
   * has ended (an Orbit kill of the boss) Pulse does nothing.
   */
  updateAreaWeapons(tickedFrames: number, nowMs: number): void {
    const weapons = this.loadout.weapons;
    let orbitOwned = false;
    for (let i = 0; i < weapons.length; i++) {
      const weapon = weapons[i]!;
      if (weapon.def.kind === 'orbit') {
        orbitOwned = true;
        this.orbit.update(weapon.stats, tickedFrames, nowMs, isWeaponEnabled(weapon.def.id));
      }
    }
    if (!orbitOwned) this.orbit.hideAll();
    for (let i = 0; i < weapons.length; i++) {
      const weapon = weapons[i]!;
      if (weapon.def.kind === 'pulse' && !this.isRunEnded()) {
        this.pulse.update(
          weapon.stats,
          weapon.cooldown,
          tickedFrames,
          nowMs,
          isWeaponEnabled(weapon.def.id),
        );
      }
    }
  }

  /**
   * Fires one projectile of owned projectile weapon `id` from (fromX, fromY) toward (toX, toY),
   * ignoring cooldown and the enabled flag (used by the bench). Returns it, or null if the pool is
   * full. Error if the weapon is not owned or is not a projectile weapon.
   */
  fireAt(id: WeaponId, fromX: number, fromY: number, toX: number, toY: number): Projectile | null {
    return this.bolts.fireAt(this.loadout.require(id), fromX, fromY, toX, toY);
  }

  /** Hides the Pulse ring (called when the run ends so a fading ring does not stay frozen). */
  hideEffects(): void {
    this.pulse.hideRing();
  }

  /** Called on scene shutdown. The blades and the ring are plain objects that need destroying. */
  destroy(): void {
    this.bolts.destroy();
    this.orbit.destroy();
    this.pulse.destroy();
  }
}
