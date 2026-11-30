import type Phaser from 'phaser';
import { SOUND_BUTTON, VOLUME_LEVELS } from '../data/audio';
import { SOUND_ICON_KEYS } from '../shared/textureKeys';

/** The icon size the hard-coded speaker coordinates below are drawn for. */
const ICON_DRAWN_FOR_PX = 32;

/**
 * Draws one sound button icon per volume level: a speaker with 3, 2 or 1 sound waves, and a
 * speaker with a red X for muted. Drawn on a dark disc so they read on any background.
 * The shapes use fixed coordinates for a 32 px icon; throws if SOUND_BUTTON.iconSize is changed.
 */
export function createSoundIcons(scene: Phaser.Scene): void {
  const size: number = SOUND_BUTTON.iconSize;
  if (size !== ICON_DRAWN_FOR_PX) {
    throw new RangeError(`Sound icons are drawn for ${ICON_DRAWN_FOR_PX} px, iconSize is ${size}`);
  }
  const centre = size / 2;
  const graphics = scene.make.graphics({}, false);
  for (let level = 0; level < VOLUME_LEVELS.length; level++) {
    const waves = VOLUME_LEVELS.length - 1 - level; // 3, 2, 1, 0
    graphics.clear();
    graphics.fillStyle(0x000000, 0.45);
    graphics.fillCircle(centre, centre, centre);
    graphics.fillStyle(0xffffff, 1);
    graphics.fillRect(7, 12, 4, 8); // speaker body
    graphics.fillTriangle(11, 12, 17, 7, 17, 25); // cone, upper part
    graphics.fillTriangle(11, 12, 17, 25, 11, 20); // cone, lower part
    graphics.lineStyle(2, 0xffffff, 1);
    for (let wave = 1; wave <= waves; wave++) {
      const radius = 3 + wave * 4;
      graphics.beginPath();
      graphics.arc(14, centre, radius, -0.7, 0.7);
      graphics.strokePath();
    }
    if (waves === 0) {
      graphics.lineStyle(3, 0xff5050, 1);
      graphics.lineBetween(20, 11, 28, 21);
      graphics.lineBetween(28, 11, 20, 21);
    }
    graphics.generateTexture(SOUND_ICON_KEYS[level]!, size, size);
  }
  graphics.destroy();
}
