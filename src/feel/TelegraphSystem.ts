import type Phaser from 'phaser';
import { BOSS_LOOK } from '../data/feel';
import { registerPool } from '../shared/poolRegistry';
import { TEXTURE_KEYS } from '../shared/textureKeys';

/** Above the ground, below the enemies (0) so a boss stands on its own warning. */
const TELEGRAPH_DEPTH = -0.5;

/** One active telegraph, as `state().telegraphs` lists it. */
export interface TelegraphInfo {
  shape: 'line';
  x: number;
  y: number;
  angle: number;
  length: number;
  width: number;
  radius: number;
}

/**
 * Pool of ground markers that show where a boss skill will hit. Render only: the hit test lives in
 * the skill machine. Only the rectangle line exists so far. A marker is shown when a telegraph
 * starts and hidden when its act starts, when it is cancelled and at a stage clear or restart.
 */
export class TelegraphSystem {
  private readonly images: Phaser.GameObjects.Image[] = [];

  constructor(scene: Phaser.Scene) {
    // Created hidden once; nothing is created or destroyed per telegraph.
    for (let slot = 0; slot < BOSS_LOOK.telegraphPoolSize; slot++) {
      this.images.push(
        scene.add
          .image(0, 0, TEXTURE_KEYS.launchBand)
          .setOrigin(0, 0.5)
          .setTint(BOSS_LOOK.telegraphColor)
          .setAlpha(BOSS_LOOK.telegraphAlpha)
          .setDepth(TELEGRAPH_DEPTH)
          .setVisible(false),
      );
    }
    registerPool({
      name: 'telegraphs',
      active: () => this.activeCount(),
      total: () => this.images.length,
    });
  }

  /**
   * Shows a line marker starting at (x, y), pointing along `angleRadians`, `lengthPx` long and
   * `widthPx` wide. Returns its slot, or -1 when every slot is in use (the skill still runs).
   */
  showLine(x: number, y: number, angleRadians: number, lengthPx: number, widthPx: number): number {
    for (let slot = 0; slot < this.images.length; slot++) {
      const image = this.images[slot]!;
      if (image.visible) continue;
      image.setPosition(x, y);
      image.setRotation(angleRadians);
      image.setDisplaySize(lengthPx, widthPx);
      image.setVisible(true);
      return slot;
    }
    return -1;
  }

  /** Hides the marker in `slot`; -1 (no marker) is ignored. */
  hide(slot: number): void {
    if (slot >= 0) this.images[slot]!.setVisible(false);
  }

  /** Hides every marker (stage clear, stage jump, run end). */
  hideAll(): void {
    for (let slot = 0; slot < this.images.length; slot++) this.images[slot]!.setVisible(false);
  }

  /** Number of markers shown. */
  activeCount(): number {
    let count = 0;
    for (let slot = 0; slot < this.images.length; slot++) {
      if (this.images[slot]!.visible) count++;
    }
    return count;
  }

  /** The shown markers. Allocates: tests only. */
  activeList(): TelegraphInfo[] {
    const list: TelegraphInfo[] = [];
    for (let slot = 0; slot < this.images.length; slot++) {
      const image = this.images[slot]!;
      if (!image.visible) continue;
      list.push({
        shape: 'line',
        x: image.x,
        y: image.y,
        angle: image.rotation,
        length: image.displayWidth,
        width: image.displayHeight,
        radius: 0,
      });
    }
    return list;
  }

  /** Drops the pool references; the display list destroys the images with the scene. */
  destroy(): void {
    this.images.length = 0;
  }
}
