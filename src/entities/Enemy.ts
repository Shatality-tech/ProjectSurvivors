import Phaser from 'phaser';
import { ENEMIES, type EnemyDef } from '../data/enemies';

/**
 * Pooled enemy: an Arcade sprite with a circular body. Used as the `classType` of the enemy
 * physics group, which adds it to the scene and gives it a body, so the constructor only calls super.
 */
export class Enemy extends Phaser.Physics.Arcade.Sprite {
  /** Type of the current life; walker until the first spawn. */
  def: EnemyDef = ENEMIES.walker;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'enemy-walker');
  }

  /** Brings this pooled enemy to life at (x, y) as the given type. */
  spawn(def: EnemyDef, x: number, y: number): void {
    this.def = def;
    this.setTexture(`enemy-${def.id}`);
    this.enableBody(true, x, y, true, true);
    // After setTexture: textures are exactly 2r x 2r, so offset 0 centres the circle on the sprite.
    (this.body as Phaser.Physics.Arcade.Body).setCircle(def.radius, 0, 0);
    this.setVelocity(0, 0);
  }

  /** Returns this enemy to the pool. disableBody (not just setActive) stops the body colliding. */
  release(): void {
    this.disableBody(true, true);
  }
}
