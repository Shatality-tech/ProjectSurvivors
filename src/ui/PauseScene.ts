import Phaser from 'phaser';
import type { GameScene } from '../run/GameScene';
import { STAT_PAUSE_LINES, STAT_STEP } from '../data/stats';
import { STAT_IDS } from '../progression/rules/stats';
import { SCENE_KEYS } from '../shared/sceneKeys';
import { formatPoints, formatStatEffectLine } from './rules/statText';

/**
 * Overlay shown while the run is paused by Esc or by the tab/window losing focus. For a class with
 * stats it also lists the points and one effect line per stat (read-only).
 */
export class PauseScene extends Phaser.Scene {
  private hasUpdated = false;
  private shownStatLines: string[] | null = null;

  constructor() {
    super(SCENE_KEYS.pause);
  }

  create(): void {
    this.hasUpdated = false;
    this.shownStatLines = null;
    const centerX = this.scale.width / 2;
    const centerY = this.scale.height / 2;
    this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, 0x000000, 0.6)
      .setOrigin(0)
      .setScrollFactor(0);
    this.add
      .text(centerX, centerY - 20, 'Paused', {
        fontFamily: 'monospace',
        fontSize: '48px',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    this.add
      .text(centerX, centerY + 40, 'Press Esc to resume', {
        fontFamily: 'monospace',
        fontSize: '20px',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    this.showStatLines(centerX);
    this.input.keyboard!.on('keydown-ESC', this.resume);
  }

  /** The stat lines on screen (`Points: N`, then one per stat), or null for a class without stats. */
  statLines(): string[] | null {
    return this.shownStatLines === null ? null : [...this.shownStatLines];
  }

  /**
   * Creates the points line and the six effect lines under the resume hint (nothing without stats)
   * and keeps them current: they redraw on the game's `stats-changed` (a grant while paused).
   */
  private showStatLines(centerX: number): void {
    const game = this.scene.get(SCENE_KEYS.game) as GameScene;
    if (game.stats.values === null) return;
    const texts: Phaser.GameObjects.Text[] = [];
    for (let index = 0; index <= STAT_IDS.length; index++) {
      texts.push(
        this.add
          .text(centerX, STAT_PAUSE_LINES.firstY + index * STAT_PAUSE_LINES.lineHeight, '', {
            fontFamily: 'monospace',
            fontSize: `${STAT_PAUSE_LINES.fontPx}px`,
            color: '#ffffff',
          })
          .setOrigin(0.5, 0),
      );
    }
    const redraw = (): void => {
      const { stats } = game;
      const values = stats.values;
      if (values === null) return;
      const lines = [formatPoints(stats.points)];
      for (const id of STAT_IDS) {
        lines.push(formatStatEffectLine(id, values[id], stats.effects, STAT_STEP));
      }
      lines.forEach((line, index) => texts[index]!.setText(line));
      this.shownStatLines = lines;
    };
    redraw();
    game.events.on('stats-changed', redraw);
    // Phaser does not clear listeners on another scene's events at shutdown.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => game.events.off('stats-changed', redraw));
  }

  override update(): void {
    this.hasUpdated = true;
  }

  /**
   * Both guards are load-bearing. The Esc that opened this overlay is still in the keyboard queue
   * and gets replayed, so it is ignored until the first update has run. While the test loop sleeps
   * Phaser also replays older key events, so anything arriving when the pause reason is not
   * 'menu' is ignored quietly.
   */
  private readonly resume = (event: KeyboardEvent): void => {
    // Auto-repeat from holding Esc must not toggle the overlay.
    if (event.repeat || !this.hasUpdated) return;
    const game = this.scene.get(SCENE_KEYS.game) as GameScene;
    if (game.pauseState.reason !== 'menu') return;
    game.resumeRun('menu');
  };
}
