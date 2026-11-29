import Phaser from 'phaser';
import type { WeaponDef } from '../data/weapons';
import type { WeaponStats } from '../logic/weaponStats';

/**
 * Pooled projectile: an Arcade sprite with a circular body. Used as the `classType` of the
 * projectile physics group, which adds it to the scene and gives it a body, so the constructor
 * only calls super.
 */
export class Projectile extends Phaser.Physics.Arcade.Sprite {
  /** Damage dealt per hit. */
  damage = 0;
  /** Enemies it can still hit; released when this reaches 0. */
  hitsLeft = 0;
  /** Where it was launched (px); range is measured from here. */
  startX = 0;
  startY = 0;
  /** Travel distance in px after which it is released. */
  range = 0;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'projectile-bolt');
  }

  /** Brings this pooled projectile to life at (x, y) with the weapon's texture, body and stats, moving at (vx, vy) px/s. */
  launch(def: WeaponDef, stats: WeaponStats, x: number, y: number, vx: number, vy: number): void {
    this.setTexture(`projectile-${def.id}`);
    this.enableBody(true, x, y, true, true);
    // After setTexture: textures are exactly 2r x 2r, so offset 0 centres the circle on the sprite.
    (this.body as Phaser.Physics.Arcade.Body).setCircle(def.radius, 0, 0);
    this.setDepth(2); // above enemies (player is 1)
    this.damage = stats.damage;
    this.hitsLeft = stats.pierce;
    this.startX = x;
    this.startY = y;
    this.range = stats.range;
    this.setVelocity(vx, vy);
  }

  /** Counts one hit; releases itself when no hits are left. */
  registerHit(): void {
    this.hitsLeft--;
    if (this.hitsLeft <= 0) this.release();
  }

  /** Returns this projectile to the pool. disableBody (not just setActive) stops the body colliding. */
  release(): void {
    this.disableBody(true, true);
  }
}
