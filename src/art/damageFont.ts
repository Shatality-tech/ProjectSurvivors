import Phaser from 'phaser';
import { CRIT } from '../data/stats';
import { FEEL } from '../data/feel';
import { TEXTURE_KEYS } from '../shared/textureKeys';
import { createCanvasTexture } from './canvasTexture';

const DIGITS = '0123456789';
const STROKE_WIDTH_PX = 3;

/** What `createDigitFont` needs to draw one digit font. */
interface DigitFontSpec {
  /** Texture key of the canvas the glyphs are drawn on. */
  readonly textureKey: string;
  /** Bitmap font key registered in the bitmap font cache. */
  readonly fontKey: string;
  /** Glyph height in px (the font size the digits are drawn at). */
  readonly fontPx: number;
}

/**
 * Generates the two digit fonts for damage numbers: the normal one and a crisp larger one for crits
 * (`CRIT.numberScale` times the size, drawn at that size, never a scaled bitmap). Returns the
 * letter spacings (px, negative) that remove the padding added around each glyph.
 */
export function createDamageDigitFonts(scene: Phaser.Scene): {
  normalLetterSpacing: number;
  critLetterSpacing: number;
} {
  return {
    normalLetterSpacing: createDigitFont(scene, {
      textureKey: TEXTURE_KEYS.damageDigits,
      fontKey: TEXTURE_KEYS.damageFont,
      fontPx: FEEL.damageNumberFontPx,
    }),
    critLetterSpacing: createDigitFont(scene, {
      textureKey: TEXTURE_KEYS.damageDigitsCrit,
      fontKey: TEXTURE_KEYS.damageFontCrit,
      fontPx: Math.round(FEEL.damageNumberFontPx * CRIT.numberScale),
    }),
  };
}

/**
 * Generates one digit font: white digits with a black outline, one cell per digit, registered as a
 * bitmap font. White so a tint can colour boss numbers. A BitmapText only rebuilds quads on
 * setText; a Text would re-upload a canvas on every hit.
 *
 * Returns the letter spacing (px, negative) that removes the padding added around each glyph, so
 * the digit pitch equals the platform font's own glyph advance.
 */
function createDigitFont(scene: Phaser.Scene, spec: DigitFontSpec): number {
  const fontCss = `bold ${spec.fontPx}px monospace`;
  const glyphWidth = measureGlyphWidth(fontCss);
  const cellWidth = Math.ceil(glyphWidth + STROKE_WIDTH_PX + 2);
  const cellHeight = spec.fontPx + STROKE_WIDTH_PX + 3;

  const texture = createCanvasTexture(
    scene.textures,
    spec.textureKey,
    DIGITS.length * cellWidth,
    cellHeight,
  );
  const context = texture.getContext();
  context.font = fontCss;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  context.lineWidth = STROKE_WIDTH_PX;
  context.strokeStyle = '#000000';
  context.fillStyle = '#ffffff';
  for (let i = 0; i < DIGITS.length; i++) {
    const centreX = i * cellWidth + cellWidth / 2;
    const centreY = cellHeight / 2;
    context.strokeText(DIGITS[i]!, centreX, centreY);
    context.fillText(DIGITS[i]!, centreX, centreY);
  }
  texture.refresh();

  const fontData = Phaser.GameObjects.RetroFont.Parse(scene, {
    image: spec.textureKey,
    'offset.x': 0,
    'offset.y': 0,
    width: cellWidth,
    height: cellHeight,
    chars: DIGITS,
    charsPerRow: DIGITS.length,
    'spacing.x': 0,
    'spacing.y': 0,
    lineSpacing: 0,
  });
  scene.cache.bitmapFont.add(spec.fontKey, fontData);
  // Pull cells together by exactly what was added around the glyph (stroke + gutter + rounding).
  return -(cellWidth - glyphWidth);
}

/** Width in px of the digit '0' in `fontCss` (monospace: every digit is as wide). */
function measureGlyphWidth(fontCss: string): number {
  const context = document.createElement('canvas').getContext('2d');
  if (context === null) throw new Error('No 2D canvas context to measure the damage font');
  context.font = fontCss;
  return context.measureText('0').width;
}
