import type Phaser from 'phaser';
import { CRIT } from '../data/stats';
import { TEXTURE_KEYS } from '../shared/textureKeys';
import { createCanvasTexture } from './canvasTexture';

/** Inner radius of the star's notches as a fraction of its outer radius (a thin 4-point star). */
const NOTCH_RADIUS_FRACTION = 0.3;

/**
 * Draws the temporary crit starburst: a white 4-point star `CRIT.burstSizePx` wide (white so the
 * image can be tinted with `CRIT.burstColor`). It sits behind a crit damage number.
 */
export function createCritBurstTexture(textures: Phaser.Textures.TextureManager): void {
  const size = CRIT.burstSizePx;
  const texture = createCanvasTexture(textures, TEXTURE_KEYS.damageCritBurst, size, size);
  const context = texture.getContext();
  const center = size / 2;
  context.fillStyle = '#ffffff';
  context.beginPath();
  // Eight vertices alternating outer (points up, right, down, left) and inner (notch) radius.
  for (let vertex = 0; vertex < 8; vertex++) {
    const angle = (vertex * Math.PI) / 4 - Math.PI / 2;
    const radius = vertex % 2 === 0 ? center : center * NOTCH_RADIUS_FRACTION;
    const x = center + Math.cos(angle) * radius;
    const y = center + Math.sin(angle) * radius;
    if (vertex === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.closePath();
  context.fill();
  texture.refresh();
}
