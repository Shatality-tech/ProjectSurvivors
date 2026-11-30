import Phaser from 'phaser';

/** Registry key under which BootScene stores the letter spacing (px, negative) for the digit font. */
export const DAMAGE_LETTER_SPACING_KEY = 'damageLetterSpacing';

/**
 * Pooled floating damage number: a BitmapText using the generated `damage` digit font. No physics
 * body (like Gem). The DamageNumberSystem moves and fades it from its start time.
 */
export class DamageNumber extends Phaser.GameObjects.BitmapText {
  /** Run-clock ms when it was shown. */
  startMs = 0;
  /** World y it started from; the rise is applied on top. */
  startY = 0;
  /** Order it was shown in (lower = older); the oldest is reused when the pool is full. */
  spawnOrder = 0;

  constructor(scene: Phaser.Scene) {
    // Size undefined = the font's own size, so glyphs draw 1:1 (no fractional scaling blur).
    super(scene, 0, 0, 'damage', '');
    // Depth 5: above enemies and gems, below the HUD (100+).
    this.setOrigin(0.5).setDepth(5);
    // Cells include a stroke gutter; BootScene stores the exact amount it added so the pitch
    // equals the measured glyph advance whatever the platform monospace font is.
    this.setLetterSpacing(scene.registry.get(DAMAGE_LETTER_SPACING_KEY) as number);
  }

  /** Shows `text` at (x, y), tinted `tint` (the digit font is white), fully opaque. */
  show(
    x: number,
    y: number,
    text: string,
    tint: number,
    startMs: number,
    spawnOrder: number,
  ): void {
    this.setText(text);
    this.setPosition(x, y);
    this.setTint(tint);
    this.setAlpha(1);
    this.startMs = startMs;
    this.startY = y;
    this.spawnOrder = spawnOrder;
    this.setActive(true).setVisible(true);
  }

  /** Returns this number to the pool. It has no body, so hiding it is enough. */
  release(): void {
    this.setActive(false).setVisible(false);
  }
}
