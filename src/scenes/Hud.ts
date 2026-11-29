import Phaser from 'phaser';

const BAR_WIDTH = 300;
const BAR_HEIGHT = 12;
const BAR_TOP = 10;

/**
 * Minimal HUD: an XP bar and "Lv N" text at the top of the screen. A plain class owned by
 * GameScene (not a scene); its objects live in the Game scene and are rebuilt on every restart.
 */
export class Hud {
  private readonly fill: Phaser.GameObjects.Rectangle;
  private readonly levelText: Phaser.GameObjects.Text;
  private shownLevel = -1;
  private shownFraction = -1;

  constructor(scene: Phaser.Scene) {
    const left = (scene.scale.width - BAR_WIDTH) / 2;
    scene.add
      .rectangle(left, BAR_TOP, BAR_WIDTH, BAR_HEIGHT, 0x000000, 0.5)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(100);
    this.fill = scene.add
      .rectangle(left, BAR_TOP, BAR_WIDTH, BAR_HEIGHT, 0x5cff8a, 1)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(101);
    this.levelText = scene.add
      .text(left - 10, BAR_TOP - 2, '', {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: '#ffffff',
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(101);
    this.update(1, 0, 1);
  }

  /** Refreshes the bar and level text; touches the game objects only when a value changed. */
  update(level: number, xp: number, xpToNext: number): void {
    const fraction = xp / xpToNext;
    if (fraction !== this.shownFraction) {
      this.shownFraction = fraction;
      this.fill.setScale(fraction, 1);
    }
    if (level !== this.shownLevel) {
      this.shownLevel = level;
      this.levelText.setText(`Lv ${level}`);
    }
  }
}
