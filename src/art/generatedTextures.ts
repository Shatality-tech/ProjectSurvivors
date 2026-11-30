import type Phaser from 'phaser';
import { FIRE_BOLT_ART, GEM_ART } from '../data/art';
import { GEM } from '../data/gems';
import { SKILLS } from '../data/skills';
import { PROJECTILE_TEXTURE_KEYS, TEXTURE_KEYS } from '../shared/textureKeys';
import { createCanvasTexture, cssColor, uploadAsPixelArt } from './canvasTexture';

/**
 * Draws the skill textures that are not sheet art: the Fire Bolt pixel sprite, a plain
 * circle for any other projectile skill, the nova ring and the strike impact flash. The orbit blade is sheet art.
 * The circle and the ring are 2r x 2r, so a circular body at offset 0 centres on them; the Fire Bolt
 * follows its pixel pattern and `Projectile.launch` offsets its body to the centre.
 */
export function createSkillTextures(scene: Phaser.Scene): void {
  const graphics = scene.make.graphics({}, false);
  for (const def of Object.values(SKILLS)) {
    const size = 2 * def.radius;
    if (def.kind === 'projectile' && def.id === 'fireBolt') {
      drawFireBoltTexture(scene.textures);
    } else if (def.kind === 'projectile') {
      graphics.fillStyle(def.color, 1);
      graphics.fillCircle(def.radius, def.radius, def.radius);
      graphics.generateTexture(PROJECTILE_TEXTURE_KEYS[def.id], size, size);
    } else if (def.kind === 'nova') {
      // Stroke inside the edge (r - 2, 3 px wide) so the ring is not clipped by the texture.
      graphics.lineStyle(3, def.color, 1);
      graphics.strokeCircle(def.radius, def.radius, def.radius - 2);
      graphics.generateTexture(TEXTURE_KEYS.novaRing, size, size);
    } else if (def.kind === 'strike') {
      drawStarburst(graphics, def.radius, def.color);
      graphics.generateTexture(TEXTURE_KEYS.strikeFlash, size, size);
    }
    graphics.clear();
  }
  graphics.destroy();
}

/** Number of points of the strike impact starburst. */
const STARBURST_POINTS = 8;
/** Inner vertex distance as a fraction of the outer radius. */
const STARBURST_INNER_FRACTION = 0.45;

/** Draws a white-orange starburst (colour fill, white core) centred in a 2r x 2r area. */
function drawStarburst(graphics: Phaser.GameObjects.Graphics, radius: number, color: number): void {
  const vertexCount = STARBURST_POINTS * 2;
  const outline: { x: number; y: number }[] = [];
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    const distance = vertex % 2 === 0 ? radius : radius * STARBURST_INNER_FRACTION;
    const angle = (vertex / vertexCount) * Math.PI * 2 - Math.PI / 2;
    outline.push({
      x: radius + Math.cos(angle) * distance,
      y: radius + Math.sin(angle) * distance,
    });
  }
  graphics.fillStyle(color, 1);
  graphics.fillPoints(outline, true);
  graphics.fillStyle(0xffffff, 1);
  graphics.fillCircle(radius, radius, radius * 0.25);
}

/**
 * The XP gem: a pixel diamond in a 2r x 2r texture (1 px outline, filled inside), drawn in
 * whole-pixel rows so it stays crisp.
 */
export function createGemTexture(textures: Phaser.Textures.TextureManager): void {
  const size = 2 * GEM.radius;
  const texture = createCanvasTexture(textures, TEXTURE_KEYS.gem, size, size);
  const context = texture.getContext();
  const half = size / 2;
  for (let row = 0; row < size; row++) {
    const rowWidth = 2 * (1 + Math.min(row, size - 1 - row)); // 2, 4, ... size, ... 4, 2
    const left = half - rowWidth / 2;
    context.fillStyle = cssColor(GEM_ART.outline);
    context.fillRect(left, row, rowWidth, 1);
    const isEdgeRow = row === 0 || row === size - 1;
    if (!isEdgeRow) {
      context.fillStyle = cssColor(GEM_ART.fill);
      context.fillRect(left + 1, row, rowWidth - 2, 1);
    }
  }
  uploadAsPixelArt(texture);
}

/** Draws FIRE_BOLT_ART cell by cell into the Fire Bolt projectile texture. */
function drawFireBoltTexture(textures: Phaser.Textures.TextureManager): void {
  const { pixelSize, palette, rows } = FIRE_BOLT_ART;
  const firstRow = rows[0];
  if (firstRow === undefined) throw new Error('FIRE_BOLT_ART has no rows');
  const width = firstRow.length * pixelSize;
  const height = rows.length * pixelSize;
  const texture = createCanvasTexture(textures, PROJECTILE_TEXTURE_KEYS.fireBolt, width, height);
  const context = texture.getContext();
  for (let row = 0; row < rows.length; row++) {
    const cells = rows[row]!;
    for (let column = 0; column < cells.length; column++) {
      const color = palette[cells[column]!];
      if (color === undefined) continue; // '.' is transparent
      context.fillStyle = cssColor(color);
      context.fillRect(column * pixelSize, row * pixelSize, pixelSize, pixelSize);
    }
  }
  uploadAsPixelArt(texture);
}
