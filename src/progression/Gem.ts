import Phaser from 'phaser';
import { TEXTURE_KEYS } from '../shared/textureKeys';

/**
 * Pooled XP gem: a plain Image with no physics body. Arcade loads every body (disabled ones too)
 * into its search tree each step, and gems have no colliders, so a distance check in GemSystem
 * does the pickup instead. Used as the `classType` of a plain (non-physics) group.
 */
export class Gem extends Phaser.GameObjects.Image {
  /** XP this gem is worth. */
  xp = 0;
  /** Order it was dropped in (lower = older); used to merge into the oldest when the pool is full. */
  spawnOrder = 0;
  /** True once the player came within pickup radius; it then flies until collected. */
  attracted = false;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, TEXTURE_KEYS.gem);
  }

  /** Brings this pooled gem to life at (x, y) worth `xp`. Depth 0.5: above the ground, under enemies. */
  drop(x: number, y: number, xp: number, spawnOrder: number): void {
    this.setPosition(x, y);
    this.setActive(true).setVisible(true);
    this.setDepth(0.5);
    this.xp = xp;
    this.spawnOrder = spawnOrder;
    this.attracted = false;
  }

  /** Returns this gem to the pool. It has no body, so hiding it is enough. */
  release(): void {
    this.setActive(false).setVisible(false);
  }
}
