import Phaser from 'phaser';

/** Banner looks: the white default and the gold MVP banner. */
export type BannerStyle = 'default' | 'mvp';

/** Text colour and size per banner style. */
const BANNER_STYLES: Readonly<Record<BannerStyle, { color: string; fontSizePx: number }>> = {
  default: { color: '#ffffff', fontSizePx: 32 },
  mvp: { color: '#ffd54a', fontSizePx: 48 },
};

/** Centred banner text, above the HUD. */
const BANNER = { fontSizePx: 32, depth: 110, centreYFraction: 0.35 };

/**
 * The stage banner: one centred, outlined text that says "Stage clear" and then the new stage's
 * name. A plain class owned by the run (its text lives in the Game scene and is rebuilt on every
 * restart). One Text object for the whole run, shown and hidden, never created per banner.
 */
export class StageBanner {
  private readonly label: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene) {
    this.label = scene.add
      .text(scene.scale.width / 2, scene.scale.height * BANNER.centreYFraction, '', {
        fontFamily: 'monospace',
        fontSize: `${BANNER.fontSizePx}px`,
        color: '#ffffff',
        stroke: '#000000',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(BANNER.depth)
      .setVisible(false);
  }

  /** Shows `text` in `style` until `hide` (one Text object, restyled in place). */
  show(text: string, style: BannerStyle = 'default'): void {
    const look = BANNER_STYLES[style];
    this.label.setColor(look.color).setFontSize(look.fontSizePx).setText(text).setVisible(true);
  }

  /** Hides the banner. */
  hide(): void {
    this.label.setVisible(false);
  }

  /** The text being shown, or null while hidden (for `state().stageBanner`). */
  get text(): string | null {
    return this.label.visible ? this.label.text : null;
  }
}
