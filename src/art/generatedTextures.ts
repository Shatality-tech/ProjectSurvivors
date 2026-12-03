import type Phaser from 'phaser';
import { FIRE_BOLT_ART, GEM_ART, LINE_ART } from '../data/art';
import { GEM } from '../data/gems';
import { COUNTER_LOOK } from '../data/skillLooks';
import { ELEMENT_PALETTE } from '../data/elements';
import {
  BUFF_AURA,
  PASSIVE_LOOKS,
  PROVOKE_RING,
  SKILLS,
  TIMED_BONUS_LOOK,
  type SkillDef,
} from '../data/skills';
import {
  BUFF_AURA_TEXTURE_KEYS,
  NOVA_TEXTURE_KEYS,
  PROJECTILE_TEXTURE_KEYS,
  TEXTURE_KEYS,
} from '../shared/textureKeys';
import { drawWindSpinRing } from './windSpinTexture';
import { createCanvasTexture, cssColor, uploadAsPixelArt } from './canvasTexture';

/**
 * Draws the skill textures that are not sheet art: the Fire Bolt pixel sprite, a plain circle for
 * any other projectile skill, one ring per nova skill (plain, or with flame tongues), one aura per
 * buff skill, the strike impact flash, the soft glow and the casting circle under the player. The orbit blade is sheet
 * art. The circle, rings and auras are 2r x 2r, so a circular body at offset 0 centres on them;
 * the Fire Bolt follows its pixel pattern and `Projectile.launch` offsets its body to the centre.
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
      drawNovaRing(graphics, def);
      graphics.generateTexture(NOVA_TEXTURE_KEYS[def.id], size, size);
    } else if (def.kind === 'buff') {
      // A ring just inside the edge, so it is not clipped by the texture.
      graphics.lineStyle(BUFF_AURA.strokePx, def.color, 1);
      graphics.strokeCircle(def.radius, def.radius, def.radius - BUFF_AURA.strokePx / 2);
      graphics.generateTexture(BUFF_AURA_TEXTURE_KEYS[def.id], size, size);
    } else if (def.kind === 'strike' && !scene.textures.exists(TEXTURE_KEYS.strikeFlash)) {
      // One shared flash texture: the first strike skill (Bash) draws it, later ones reuse it.
      drawStarburst(graphics, def.radius, def.color);
      graphics.generateTexture(TEXTURE_KEYS.strikeFlash, size, size);
    }
    graphics.clear();
  }
  drawLineTextures(graphics);
  drawBonusGlow(graphics);
  graphics.generateTexture(
    TEXTURE_KEYS.bonusGlow,
    2 * TIMED_BONUS_LOOK.glowRadius,
    2 * TIMED_BONUS_LOOK.glowRadius,
  );
  graphics.clear();
  drawCastCircle(graphics);
  graphics.generateTexture(TEXTURE_KEYS.castCircle, 2 * CAST_CIRCLE_RADIUS, 2 * CAST_CIRCLE_RADIUS);
  graphics.clear();
  drawCounterRing(graphics);
  graphics.generateTexture(
    TEXTURE_KEYS.counterRing,
    2 * COUNTER_LOOK.ringRadiusPx,
    2 * COUNTER_LOOK.ringRadiusPx,
  );
  graphics.clear();
  drawPassiveLookTextures(graphics);
  graphics.destroy();
}

/**
 * The white textures of the passive evolution looks (tinted at runtime): a ring, an oval and a
 * soft glow of three stacked discs.
 */
function drawPassiveLookTextures(graphics: Phaser.GameObjects.Graphics): void {
  const { ringSizePx, ringStrokePx, mountWidthPx, mountHeightPx, glowSizePx } = PASSIVE_LOOKS;
  graphics.lineStyle(ringStrokePx, 0xffffff, 1);
  graphics.strokeCircle(ringSizePx / 2, ringSizePx / 2, ringSizePx / 2 - ringStrokePx / 2);
  graphics.generateTexture(TEXTURE_KEYS.passiveRing, ringSizePx, ringSizePx);
  graphics.clear();

  graphics.fillStyle(0xffffff, 1);
  graphics.fillEllipse(mountWidthPx / 2, mountHeightPx / 2, mountWidthPx, mountHeightPx);
  graphics.generateTexture(TEXTURE_KEYS.passiveMount, mountWidthPx, mountHeightPx);
  graphics.clear();

  const half = glowSizePx / 2;
  for (const [fraction, alpha] of [
    [1, 0.3],
    [0.7, 0.4],
    [0.4, 0.5],
  ] as const) {
    graphics.fillStyle(0xffffff, alpha);
    graphics.fillCircle(half, half, half * fraction);
  }
  graphics.generateTexture(TEXTURE_KEYS.passiveGlow, glowSizePx, glowSizePx);
  graphics.clear();
}

/** Half the angle the crescent spans, radians (70 degrees). */
const WAVE_ARC_HALF_RAD = (70 * Math.PI) / 180;

/**
 * The line kind's white textures (tinted per skill at runtime): a thrust streak tapering from a
 * wide base at the left edge to a point at the right, a blunt rounded band the same size (Bowling
 * Bash's launch trail and streak), and a crescent whose convex edge faces right.
 */
function drawLineTextures(graphics: Phaser.GameObjects.Graphics): void {
  const width = LINE_ART.thrustWidth;
  const height = LINE_ART.thrustHeight;
  graphics.fillStyle(0xffffff, 1);
  graphics.fillTriangle(0, 0, 0, height, width, height / 2);
  graphics.generateTexture(TEXTURE_KEYS.lineThrust, width, height);
  graphics.clear();

  // Blunt band for Bowling Bash's trail: a sword skill must not look like a spear.
  graphics.fillStyle(0xffffff, 1);
  graphics.fillRoundedRect(0, 0, width, height, height / 2);
  graphics.generateTexture(TEXTURE_KEYS.launchBand, width, height);
  graphics.clear();

  const radius = 20;
  graphics.lineStyle(6, 0xffffff, 1);
  graphics.beginPath();
  graphics.arc(2, LINE_ART.waveHeight / 2, radius, -WAVE_ARC_HALF_RAD, WAVE_ARC_HALF_RAD);
  graphics.strokePath();
  graphics.generateTexture(TEXTURE_KEYS.lineWave, LINE_ART.waveWidth, LINE_ART.waveHeight);
  graphics.clear();
}

/** Radius, stroke width (px) and inner fill alpha of the casting circle texture. */
const CAST_CIRCLE_RADIUS = 22;
const CAST_CIRCLE_STROKE_PX = 3;
const CAST_CIRCLE_FILL_ALPHA = 0.15;

/** A white ring just inside the edge with a faint fill, so it reads as a circle on the ground. */
function drawCastCircle(graphics: Phaser.GameObjects.Graphics): void {
  graphics.fillStyle(0xffffff, CAST_CIRCLE_FILL_ALPHA);
  graphics.fillCircle(CAST_CIRCLE_RADIUS, CAST_CIRCLE_RADIUS, CAST_CIRCLE_RADIUS);
  graphics.lineStyle(CAST_CIRCLE_STROKE_PX, 0xffffff, 1);
  graphics.strokeCircle(
    CAST_CIRCLE_RADIUS,
    CAST_CIRCLE_RADIUS,
    CAST_CIRCLE_RADIUS - CAST_CIRCLE_STROKE_PX / 2,
  );
}

/** Counter Attack's ring: a white stroke just inside the edge, no fill. */
function drawCounterRing(graphics: Phaser.GameObjects.Graphics): void {
  const { ringRadiusPx, ringStrokePx } = COUNTER_LOOK;
  graphics.lineStyle(ringStrokePx, 0xffffff, 1);
  graphics.strokeCircle(ringRadiusPx, ringRadiusPx, ringRadiusPx - ringStrokePx / 2);
}

/** Number of flame tongues around a flame burst ring. */
const FLAME_TONGUE_COUNT = 12;
/** Radius of the flame burst's ring as a fraction of the texture radius; the tongues fill the rest. */
const FLAME_RING_FRACTION = 0.72;
/** Half the angular width of a tongue's base, as a fraction of the angle between two tongues. */
const FLAME_TONGUE_HALF_WIDTH = 0.3;

/**
 * A nova's ring in a 2r x 2r area: `plain` is a 3 px ring just inside the edge, `filledRing` a
 * thicker ring with a translucent fill, `windSpin` a ring with two crescents, `flameBurst` a fire ring with flame tongues pointing out
 * to the edge and a light inner stroke.
 */
function drawNovaRing(graphics: Phaser.GameObjects.Graphics, def: SkillDef): void {
  const radius = def.radius;
  if (def.look === 'plain') {
    graphics.lineStyle(3, def.color, 1);
    graphics.strokeCircle(radius, radius, radius - 2);
    return;
  }
  if (def.look === 'filledRing') {
    graphics.fillStyle(def.color, PROVOKE_RING.fillAlpha);
    graphics.fillCircle(radius, radius, radius - 2);
    graphics.lineStyle(PROVOKE_RING.strokePx, def.color, 1);
    graphics.strokeCircle(radius, radius, radius - PROVOKE_RING.strokePx / 2);
    return;
  }
  if (def.look === 'windSpin') {
    drawWindSpinRing(graphics, radius, def.color);
    return;
  }
  const fire = ELEMENT_PALETTE.fire;
  const ringRadius = radius * FLAME_RING_FRACTION;
  const tongueStep = (Math.PI * 2) / FLAME_TONGUE_COUNT;
  graphics.fillStyle(fire.main, 1);
  for (let tongue = 0; tongue < FLAME_TONGUE_COUNT; tongue++) {
    const angle = tongue * tongueStep;
    const baseAngleA = angle - tongueStep * FLAME_TONGUE_HALF_WIDTH;
    const baseAngleB = angle + tongueStep * FLAME_TONGUE_HALF_WIDTH;
    graphics.fillTriangle(
      radius + Math.cos(baseAngleA) * ringRadius,
      radius + Math.sin(baseAngleA) * ringRadius,
      radius + Math.cos(baseAngleB) * ringRadius,
      radius + Math.sin(baseAngleB) * ringRadius,
      radius + Math.cos(angle) * (radius - 1),
      radius + Math.sin(angle) * (radius - 1),
    );
  }
  graphics.lineStyle(4, fire.main, 1);
  graphics.strokeCircle(radius, radius, ringRadius);
  graphics.lineStyle(2, fire.light, 1);
  graphics.strokeCircle(radius, radius, ringRadius - 3);
  if (def.innerBurst !== null) {
    // A brighter ring marking the inner burst. Exact only at the base range: a range modifier scales
    // the whole ring, while the inner radius stays fixed.
    const innerRingRadius = radius * (def.innerBurst.radiusPx / def.base.range);
    graphics.lineStyle(3, 0xffffff, 1);
    graphics.strokeCircle(radius, radius, innerRingRadius);
  }
}

/** A white disc in three concentric fills, so it fades softly at the edge; tinted per bonus at runtime. */
function drawBonusGlow(graphics: Phaser.GameObjects.Graphics): void {
  const { glowRadius, alphas } = TIMED_BONUS_LOOK;
  for (let step = 0; step < alphas.length; step++) {
    const stepRadius = (glowRadius * (alphas.length - step)) / alphas.length;
    graphics.fillStyle(0xffffff, alphas[step]);
    graphics.fillCircle(glowRadius, glowRadius, stepRadius);
  }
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
