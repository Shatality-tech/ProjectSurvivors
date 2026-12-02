import type Phaser from 'phaser';
import { CONE_LOOK } from '../data/skillLooks';

/**
 * Draws a white wedge `angleDeg` wide (up to a full circle) pointing right, with its apex at the
 * centre of a square `2 * CONE_LOOK.textureRadiusPx` texture, so the image is centred on the player
 * and scaled to the cone's range. Returns the texture key (tinted per skill at runtime). Called
 * once per angle, never per frame.
 */
export function drawConeFanTexture(scene: Phaser.Scene, angleDeg: number): string {
  const radius = CONE_LOOK.textureRadiusPx;
  const key = `cone-fan-${angleDeg}`;
  if (scene.textures.exists(key)) return key;
  const graphics = scene.make.graphics({}, false);
  graphics.fillStyle(0xffffff, 1);
  if (angleDeg >= 360) {
    graphics.fillCircle(radius, radius, radius);
  } else {
    const halfAngleRad = (angleDeg / 2) * (Math.PI / 180);
    graphics.slice(radius, radius, radius, -halfAngleRad, halfAngleRad, false);
    graphics.fillPath();
  }
  graphics.generateTexture(key, 2 * radius, 2 * radius);
  graphics.destroy();
  return key;
}
