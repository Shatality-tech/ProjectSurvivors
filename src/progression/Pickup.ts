import Phaser from 'phaser';
import type { PickupKind } from '../data/pickups';

/** What a pooled floor object is: one of the pickup kinds or the treasure chest. */
export type FloorItemKind = PickupKind | 'chest';

/**
 * Pooled floor pickup or chest: a plain Image with no physics body (like `Gem`; a distance check in
 * `PickupSystem` does the collecting). Used as the `classType` of a plain group.
 */
export class Pickup extends Phaser.GameObjects.Image {
  /** What this object is while active. */
  kind: FloorItemKind = 'redPotion';

  constructor(scene: Phaser.Scene, x: number, y: number, textureKey: string) {
    super(scene, x, y, textureKey);
  }

  /** Brings this pooled object to life at (x, y) as `kind`, drawn with `textureKey`. Depth 0.5, like gems. */
  drop(kind: FloorItemKind, textureKey: string, x: number, y: number): void {
    this.kind = kind;
    this.setTexture(textureKey);
    this.setPosition(x, y);
    this.setActive(true).setVisible(true);
    this.setDepth(0.5);
  }

  /** Returns this object to the pool. It has no body, so hiding it is enough. */
  release(): void {
    this.setActive(false).setVisible(false);
  }
}
