import Phaser from 'phaser';
import { REGISTRY_KEYS } from '../shared/registryKeys';
import { TEXTURE_KEYS } from '../shared/textureKeys';

/**
 * Pooled floating damage number: a BitmapText using the generated `damage` digit font. No physics
 * body (like Gem). The DamageNumberSystem moves and fades it from its start time.
 */
export class DamageNumber extends Phaser.GameObjects.BitmapText {
  /** Run-clock ms when it was shown. */
  startMs = 0;
  /** World x and y it started from; the hop and drift are applied on top. */
  startX = 0;
  startY = 0;
  /** Order it was shown in (lower = older); the oldest is reused when the pool is full. */
  spawnOrder = 0;

  constructor(scene: Phaser.Scene) {
    // Size undefined = the font's own size, so glyphs draw 1:1 (no fractional scaling blur).
    super(scene, 0, 0, TEXTURE_KEYS.damageFont, '');
    // Depth 5: above enemies and gems, below the HUD (100+).
    this.setOrigin(0.5).setDepth(5);
    // Cells include a stroke gutter; BootScene stores the exact amount it added so the pitch
    // equals the measured glyph advance whatever the platform monospace font is.
    this.setLetterSpacing(scene.registry.get(REGISTRY_KEYS.damageLetterSpacing) as number);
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
    this.startX = x;
    this.startY = y;
    this.spawnOrder = spawnOrder;
    this.setActive(true).setVisible(true);
  }

  /** Returns this number to the pool. It has no body, so hiding it is enough. */
  release(): void {
    this.setActive(false).setVisible(false);
  }
}
