import type Phaser from 'phaser';
import {
  BUFF_ICON_ART,
  ENEMY_ART,
  GROUND_ART,
  GROUND_RECOLORS,
  type GroundId,
  ORBIT_BLADE_ART,
  SHEET,
  STRIKE_LOOK_ART,
} from '../data/art';
import { CHARACTERS } from '../data/characters';
import { ENEMIES } from '../data/enemies';
import {
  BUFF_ICON_TEXTURE_KEYS,
  CHARACTER_TEXTURE_KEYS,
  ENEMY_TEXTURE_KEYS,
  GROUND_TEXTURE_KEYS,
  TEXTURE_KEYS,
} from '../shared/textureKeys';
import { createCanvasTexture, cssColor, uploadAsPixelArt } from './canvasTexture';

/**
 * Draws every texture that comes from the sprite sheet: each character, each enemy type, the Orbit
 * blade, Bash's sword and slash, the buff icons and the tiled ground. Returns texture key → sheet frame, for `state().art`.
 * Throws if the sheet did not load.
 */
export function createSheetTextures(
  textures: Phaser.Textures.TextureManager,
): Record<string, number> {
  if (!textures.exists(SHEET.key)) {
    throw new Error(`Sprite sheet missing: ${SHEET.path} did not load`);
  }
  const sheet = textures.get(SHEET.key);
  const sourceFrames: Record<string, number> = {};
  for (const character of Object.values(CHARACTERS)) {
    const key = CHARACTER_TEXTURE_KEYS[character.id];
    drawSpriteTexture(textures, sheet, key, character.art.frame, character.art.size, sourceFrames);
  }
  for (const def of Object.values(ENEMIES)) {
    const art = ENEMY_ART[def.id];
    drawSpriteTexture(
      textures,
      sheet,
      ENEMY_TEXTURE_KEYS[def.id],
      art.frame,
      art.size,
      sourceFrames,
    );
  }
  drawSpriteTexture(
    textures,
    sheet,
    TEXTURE_KEYS.orbitBlade,
    ORBIT_BLADE_ART.frame,
    ORBIT_BLADE_ART.size,
    sourceFrames,
  );
  drawSpriteTexture(
    textures,
    sheet,
    TEXTURE_KEYS.strikeSword,
    STRIKE_LOOK_ART.swordFrame,
    STRIKE_LOOK_ART.swordSize,
    sourceFrames,
  );
  drawSpriteTexture(
    textures,
    sheet,
    TEXTURE_KEYS.strikeSlash,
    STRIKE_LOOK_ART.slashFrame,
    STRIKE_LOOK_ART.slashSize,
    sourceFrames,
  );
  for (const id of Object.keys(BUFF_ICON_ART) as (keyof typeof BUFF_ICON_ART)[]) {
    const art = BUFF_ICON_ART[id];
    drawSpriteTexture(
      textures,
      sheet,
      BUFF_ICON_TEXTURE_KEYS[id],
      art.frame,
      art.size,
      sourceFrames,
      art.tint,
    );
  }
  for (const groundId of Object.keys(GROUND_TEXTURE_KEYS) as GroundId[]) {
    drawGroundTexture(textures, sheet, groundId);
  }
  return sourceFrames;
}

/**
 * Draws sheet frame `frame` into its own canvas texture `key`, `size` x `size` px, and records the
 * source frame. Pre-scaling the texture (instead of scaling the sprite) keeps Arcade body radii
 * whole numbers: a scaled sprite gets halfWidth = floor(size * scale / 2), which can lose a pixel.
 * A `tint` washes the drawn pixels (not the transparent ones) in that colour.
 */
function drawSpriteTexture(
  textures: Phaser.Textures.TextureManager,
  sheet: Phaser.Textures.Texture,
  key: string,
  frame: number,
  size: number,
  sourceFrames: Record<string, number>,
  tint?: number,
): void {
  const texture = createCanvasTexture(textures, key, size, size);
  const context = texture.getContext();
  context.imageSmoothingEnabled = false;
  drawSheetFrame(sheet, context, frame, 0, 0, size);
  if (tint !== undefined) washInColor(context, size, tint);
  uploadAsPixelArt(texture);
  sourceFrames[key] = frame;
}

/** Share of the tint colour mixed into the drawn pixels of a tinted icon. */
const TINT_STRENGTH = 0.6;

/** Mixes `color` into the opaque pixels of a `size` x `size` canvas, leaving transparent ones alone. */
function washInColor(context: CanvasRenderingContext2D, size: number, color: number): void {
  context.globalCompositeOperation = 'source-atop';
  context.globalAlpha = TINT_STRENGTH;
  context.fillStyle = cssColor(color);
  context.fillRect(0, 0, size, size);
  context.globalAlpha = 1;
  context.globalCompositeOperation = 'source-over';
}

/** One ground: GROUND_ART.layout drawn tile by tile, then recoloured with that ground's swaps. */
function drawGroundTexture(
  textures: Phaser.Textures.TextureManager,
  sheet: Phaser.Textures.Texture,
  groundId: GroundId,
): void {
  const tileSize = GROUND_ART.drawnTileSize;
  const side = GROUND_ART.layout.length * tileSize;
  const texture = createCanvasTexture(textures, GROUND_TEXTURE_KEYS[groundId], side, side);
  const context = texture.getContext();
  context.imageSmoothingEnabled = false;
  for (let row = 0; row < GROUND_ART.layout.length; row++) {
    const cells = GROUND_ART.layout[row]!;
    for (let column = 0; column < cells.length; column++) {
      drawSheetFrame(sheet, context, cells[column]!, column * tileSize, row * tileSize, tileSize);
    }
  }
  recolorGround(context, side, GROUND_RECOLORS[groundId]);
  uploadAsPixelArt(texture);
}

/** Draws one sheet tile onto `context` at (x, y), scaled to `size` px without smoothing. */
function drawSheetFrame(
  sheet: Phaser.Textures.Texture,
  context: CanvasRenderingContext2D,
  frame: number,
  x: number,
  y: number,
  size: number,
): void {
  const tile = sheet.get(frame);
  const image = sheet.getSourceImage() as CanvasImageSource;
  context.drawImage(image, tile.cutX, tile.cutY, SHEET.tileSize, SHEET.tileSize, x, y, size, size);
}

/** Replaces exact RGB matches from `swaps` in place (alpha kept). No swaps leaves the pack's colours. */
function recolorGround(
  context: CanvasRenderingContext2D,
  side: number,
  swaps: readonly { readonly from: number; readonly to: number }[],
): void {
  if (swaps.length === 0) return;
  const image = context.getImageData(0, 0, side, side);
  const pixels = image.data;
  for (let i = 0; i < pixels.length; i += 4) {
    const rgb = (pixels[i]! << 16) | (pixels[i + 1]! << 8) | pixels[i + 2]!;
    for (const { from, to } of swaps) {
      if (rgb !== from) continue;
      pixels[i] = (to >> 16) & 0xff;
      pixels[i + 1] = (to >> 8) & 0xff;
      pixels[i + 2] = to & 0xff;
      break;
    }
  }
  context.putImageData(image, 0, 0);
}
