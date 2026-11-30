import Phaser from 'phaser';
import { FEEL } from '../data/feel';
import { TEXTURE_KEYS } from '../shared/textureKeys';
import { createCanvasTexture } from './canvasTexture';

const DIGITS = '0123456789';
const STROKE_WIDTH_PX = 3;

/**
 * Generates the digit font for damage numbers: white digits with a black outline, one cell per
 * digit, registered as the `damageFont` bitmap font. White so a tint can colour boss numbers.
 * A BitmapText only rebuilds quads on setText; a Text would re-upload a canvas on every hit.
 *
 * Returns the letter spacing (px, negative) that removes the padding added around each glyph, so
 * the digit pitch equals the platform font's own glyph advance.
 */
export function createDamageDigitFont(scene: Phaser.Scene): number {
  const fontCss = `bold ${FEEL.damageNumberFontPx}px monospace`;
  const glyphWidth = measureGlyphWidth(fontCss);
  const cellWidth = Math.ceil(glyphWidth + STROKE_WIDTH_PX + 2);
  const cellHeight = FEEL.damageNumberFontPx + STROKE_WIDTH_PX + 3;

  const texture = createCanvasTexture(
    scene.textures,
    TEXTURE_KEYS.damageDigits,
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
    image: TEXTURE_KEYS.damageDigits,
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
  scene.cache.bitmapFont.add(TEXTURE_KEYS.damageFont, fontData);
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
