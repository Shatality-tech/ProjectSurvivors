import type Phaser from 'phaser';
import { ENEMY_ART } from '../data/art';
import { ENEMIES, type EnemyId } from '../data/enemies';
import { STATUS_LOOKS } from '../data/statusLooks';
import {
  ICE_BLOCK_TEXTURE_KEYS,
  SNARE_TEXTURE_KEYS,
  STATUS_ICON_KEYS,
  STUN_STAR_TEXTURE_KEYS,
} from '../shared/textureKeys';
import { createCanvasTexture, cssColor, uploadAsPixelArt } from './canvasTexture';

/** One star of the stun cycle moves this many degrees per frame (a 120 degree turn loops the cycle). */
const STAR_DEGREES_PER_FRAME = 30;
/** Three stars, evenly spaced around the orbit. */
const STAR_COUNT = 3;

/**
 * Draws every status look texture at boot: an ice block and a snare ring per enemy type, the stun
 * star frames, the Zzz and the Provoke mark. All are canvas textures with NEAREST filtering.
 * The boss gets an ice block and a snare too (it is immune): that keeps the key tables total.
 */
export function createStatusLookTextures(scene: Phaser.Scene): void {
  for (const id of Object.keys(ENEMIES) as EnemyId[]) {
    drawIceBlock(scene, id);
    drawSnare(scene, id);
  }
  for (let frame = 0; frame < STUN_STAR_TEXTURE_KEYS.length; frame++) drawStunStars(scene, frame);
  drawSleepZ(scene);
  drawProvokeMark(scene);
}

/** A square of the enemy's draw size: translucent ice, a 1 px outline and two highlight strokes top-left. */
function drawIceBlock(scene: Phaser.Scene, id: EnemyId): void {
  const size = ENEMY_ART[id].size;
  const texture = createCanvasTexture(scene.textures, ICE_BLOCK_TEXTURE_KEYS[id], size, size);
  const context = texture.getContext();
  context.globalAlpha = STATUS_LOOKS.iceFillAlpha;
  context.fillStyle = cssColor(STATUS_LOOKS.iceFill);
  context.fillRect(0, 0, size, size);
  context.globalAlpha = 1;
  context.fillStyle = cssColor(STATUS_LOOKS.iceOutline);
  context.fillRect(0, 0, size, 1);
  context.fillRect(0, size - 1, size, 1);
  context.fillRect(0, 0, 1, size);
  context.fillRect(size - 1, 0, 1, size);
  context.fillStyle = cssColor(STATUS_LOOKS.iceHighlight);
  for (const stroke of STATUS_LOOKS.iceHighlightStrokes) {
    context.fillRect(stroke.x, stroke.y, stroke.width, stroke.height);
  }
  uploadAsPixelArt(texture);
}

/** An elliptical ring (earth colour) with dark notches at the ends of both axes. */
function drawSnare(scene: Phaser.Scene, id: EnemyId): void {
  const size = ENEMY_ART[id].size;
  const width = Math.round(size * STATUS_LOOKS.snareWidthScale);
  const height = Math.round(size * STATUS_LOOKS.snareHeightScale);
  const texture = createCanvasTexture(scene.textures, SNARE_TEXTURE_KEYS[id], width, height);
  const context = texture.getContext();
  const centreX = width / 2;
  const centreY = height / 2;
  context.strokeStyle = cssColor(STATUS_LOOKS.snareColor);
  context.lineWidth = STATUS_LOOKS.snareLineWidth;
  context.beginPath();
  context.ellipse(centreX, centreY, centreX - 1, centreY - 1, 0, 0, 2 * Math.PI);
  context.stroke();
  context.fillStyle = cssColor(STATUS_LOOKS.snareNotchColor);
  context.fillRect(0, Math.floor(centreY) - 1, 3, 2);
  context.fillRect(width - 3, Math.floor(centreY) - 1, 3, 2);
  context.fillRect(Math.floor(centreX) - 1, 0, 2, 2);
  context.fillRect(Math.floor(centreX) - 1, height - 2, 2, 2);
  uploadAsPixelArt(texture);
}

/** Three small stars on an ellipse, turned by `frame` steps; stars on the far half are fainter. */
function drawStunStars(scene: Phaser.Scene, frame: number): void {
  const { starTextureWidth: width, starTextureHeight: height, starSizePx: starSize } = STATUS_LOOKS;
  const texture = createCanvasTexture(
    scene.textures,
    STUN_STAR_TEXTURE_KEYS[frame]!,
    width,
    height,
  );
  const context = texture.getContext();
  context.fillStyle = cssColor(STATUS_LOOKS.starColor);
  const half = starSize / 2;
  for (let star = 0; star < STAR_COUNT; star++) {
    const degrees = (360 / STAR_COUNT) * star + STAR_DEGREES_PER_FRAME * frame;
    const radians = (degrees * Math.PI) / 180;
    const x = Math.round(width / 2 + STATUS_LOOKS.starOrbitRadiusX * Math.cos(radians));
    const y = Math.round(height / 2 + STATUS_LOOKS.starOrbitRadiusY * Math.sin(radians));
    // Negative sine = the upper half of the ellipse = the far side of the circling stars.
    context.globalAlpha = Math.sin(radians) < 0 ? STATUS_LOOKS.starFarAlpha : 1;
    // A plus-shaped star, starSize wide and tall.
    context.fillRect(x - 1, y - half, 2, starSize);
    context.fillRect(x - half, y - 1, starSize, 2);
  }
  context.globalAlpha = 1;
  uploadAsPixelArt(texture);
}

/** "Zzz": three bold Zs in rising sizes, white with a dark outline. */
function drawSleepZ(scene: Phaser.Scene): void {
  const { sleepTextureWidth: width, sleepTextureHeight: height } = STATUS_LOOKS;
  const texture = createCanvasTexture(scene.textures, STATUS_ICON_KEYS.sleep, width, height);
  const context = texture.getContext();
  context.textBaseline = 'alphabetic';
  context.lineJoin = 'round';
  context.lineWidth = STATUS_LOOKS.sleepOutlineWidth;
  for (const letter of STATUS_LOOKS.sleepLetters) {
    context.font = `bold ${letter.sizePx}px monospace`;
    context.strokeStyle = cssColor(STATUS_LOOKS.sleepOutline);
    context.strokeText('Z', letter.x, letter.baselineY);
    context.fillStyle = cssColor(STATUS_LOOKS.sleepColor);
    context.fillText('Z', letter.x, letter.baselineY);
  }
  uploadAsPixelArt(texture);
}

/** The RO anger mark: four short curved strokes, one around each corner, red with a dark outline. */
function drawProvokeMark(scene: Phaser.Scene): void {
  const size = STATUS_LOOKS.markSizePx;
  const texture = createCanvasTexture(scene.textures, STATUS_ICON_KEYS.provoke, size, size);
  const context = texture.getContext();
  const reach = size * STATUS_LOOKS.markReachScale;
  const strokeCorners = (color: number, lineWidth: number): void => {
    context.strokeStyle = cssColor(color);
    context.lineWidth = lineWidth;
    const corners = [
      { x: 0, y: 0, from: 0 },
      { x: size, y: 0, from: 0.5 },
      { x: size, y: size, from: 1 },
      { x: 0, y: size, from: 1.5 },
    ];
    for (const corner of corners) {
      context.beginPath();
      context.arc(corner.x, corner.y, reach, corner.from * Math.PI, (corner.from + 0.5) * Math.PI);
      context.stroke();
    }
  };
  strokeCorners(STATUS_LOOKS.markOutline, STATUS_LOOKS.markOutlineWidth);
  strokeCorners(STATUS_LOOKS.markColor, STATUS_LOOKS.markLineWidth);
  uploadAsPixelArt(texture);
}
