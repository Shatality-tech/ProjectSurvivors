import type Phaser from 'phaser';
import { FIRE_WALL_LOOK, PLAYER_STATUS_LOOK } from '../data/feel';
import { FIRE_WALL_PILLAR_TEXTURE_KEY, PLAYER_STATUS_TEXTURE_KEYS } from '../shared/textureKeys';
import { createCanvasTexture, cssColor, uploadAsPixelArt } from './canvasTexture';

/**
 * Draws the temporary looks of the player statuses and the Fire Wall at boot: a blue down chevron
 * (slow), a flame (burn), a purple skull mark (curse) and the flame pillar of the wall. Canvas
 * textures with NEAREST filtering. The stun icon is the existing stun star texture.
 */
export function createPlayerStatusTextures(scene: Phaser.Scene): void {
  drawSlowChevron(scene);
  drawBurnFlame(scene);
  drawCurseSkull(scene);
  drawWallPillar(scene);
}

function drawSlowChevron(scene: Phaser.Scene): void {
  const size = PLAYER_STATUS_LOOK.iconSizePx;
  const texture = createCanvasTexture(scene.textures, PLAYER_STATUS_TEXTURE_KEYS.slow, size, size);
  const context = texture.getContext();
  context.strokeStyle = cssColor(PLAYER_STATUS_LOOK.slowColor.main);
  context.lineWidth = 2;
  context.lineJoin = 'miter';
  // Two stacked down chevrons.
  for (const topY of [1, 5]) {
    context.beginPath();
    context.moveTo(1, topY);
    context.lineTo(size / 2, topY + 4);
    context.lineTo(size - 1, topY);
    context.stroke();
  }
  uploadAsPixelArt(texture);
}

function drawBurnFlame(scene: Phaser.Scene): void {
  const size = PLAYER_STATUS_LOOK.iconSizePx;
  const texture = createCanvasTexture(scene.textures, PLAYER_STATUS_TEXTURE_KEYS.burn, size, size);
  const context = texture.getContext();
  drawFlame(
    context,
    size,
    size,
    PLAYER_STATUS_LOOK.burnColor.main,
    PLAYER_STATUS_LOOK.burnColor.light,
  );
  uploadAsPixelArt(texture);
}

function drawCurseSkull(scene: Phaser.Scene): void {
  const size = PLAYER_STATUS_LOOK.iconSizePx;
  const texture = createCanvasTexture(scene.textures, PLAYER_STATUS_TEXTURE_KEYS.curse, size, size);
  const context = texture.getContext();
  const palette = PLAYER_STATUS_LOOK.curseColor;
  context.fillStyle = cssColor(palette.light);
  context.fillRect(1, 0, size - 2, size - 3); // cranium
  context.fillRect(2, size - 3, size - 4, 3); // jaw
  context.fillStyle = cssColor(palette.dark);
  context.fillRect(2, 3, 2, 3); // eyes
  context.fillRect(size - 4, 3, 2, 3);
  context.fillRect(4, size - 2, 1, 2); // teeth gaps
  context.fillRect(size - 5, size - 2, 1, 2);
  uploadAsPixelArt(texture);
}

function drawWallPillar(scene: Phaser.Scene): void {
  const { pillarWidthPx: width, pillarHeightPx: height } = FIRE_WALL_LOOK;
  const texture = createCanvasTexture(scene.textures, FIRE_WALL_PILLAR_TEXTURE_KEY, width, height);
  const context = texture.getContext();
  drawFlame(context, width, height, FIRE_WALL_LOOK.pillarColor, FIRE_WALL_LOOK.pillarCoreColor);
  uploadAsPixelArt(texture);
}

/** A teardrop flame filling the canvas: an outer body in `outerColor`, a smaller core in `coreColor`. */
function drawFlame(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  outerColor: number,
  coreColor: number,
): void {
  const fillTeardrop = (scale: number, color: number): void => {
    const centerX = width / 2;
    const halfWidth = (width / 2) * scale;
    const bottomY = height;
    const topY = height * (1 - scale);
    context.fillStyle = cssColor(color);
    context.beginPath();
    context.moveTo(centerX, topY);
    context.quadraticCurveTo(
      centerX + halfWidth * 1.1,
      bottomY - halfWidth * 1.6,
      centerX + halfWidth,
      bottomY - halfWidth,
    );
    context.arc(centerX, bottomY - halfWidth, halfWidth, 0, Math.PI);
    context.quadraticCurveTo(centerX - halfWidth * 1.1, bottomY - halfWidth * 1.6, centerX, topY);
    context.fill();
  };
  fillTeardrop(1, outerColor);
  fillTeardrop(0.5, coreColor);
}
