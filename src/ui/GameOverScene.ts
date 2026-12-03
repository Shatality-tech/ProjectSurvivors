import Phaser from 'phaser';
import { END_SCREEN_DAMAGE } from '../data/ui';
import { formatRunTime, type RunSummary } from '../run/rules/runSummary';
import { SCENE_KEYS } from '../shared/sceneKeys';
import { OUTCOME_TITLES, RESTART_HINT } from './rules/endScreenText';

/** Canvas height the end screen layout is designed for, px. */
const DESIGN_HEIGHT_PX = 540;

/** Overlay shown over the frozen (paused) Game scene when the run ends (victory, time up or death). Restarts the run. */
export class GameOverScene extends Phaser.Scene {
  private summary: RunSummary = {
    timeMs: 0,
    kills: 0,
    level: 1,
    outcome: 'died',
    damageRows: [],
  };
  private restarting = false;

  constructor() {
    super(SCENE_KEYS.gameOver);
  }

  init(data: RunSummary): void {
    this.summary = data;
  }

  create(): void {
    this.restarting = false;
    const centerX = this.scale.width / 2;
    // The layout is designed for 540 px height (y measured from the top); centre it on taller canvases.
    const topY = (this.scale.height - DESIGN_HEIGHT_PX) / 2;
    this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, 0x000000, 0.6)
      .setOrigin(0)
      .setScrollFactor(0);
    const addLine = (y: number, text: string, fontSize: number): void => {
      this.add
        .text(centerX, topY + y, text, {
          fontFamily: 'monospace',
          fontSize: `${fontSize}px`,
          color: '#ffffff',
        })
        .setOrigin(0.5);
    };
    addLine(70, OUTCOME_TITLES[this.summary.outcome], 48);
    addLine(130, `Time ${formatRunTime(this.summary.timeMs)}`, 24);
    addLine(160, `Kills ${this.summary.kills}`, 24);
    addLine(190, `Level ${this.summary.level}`, 24);
    this.addDamageTable(centerX, topY);
    addLine(440, RESTART_HINT, 20);

    const keyboard = this.input.keyboard!;
    keyboard.on('keydown-ENTER', this.restart);
    keyboard.on('keydown-SPACE', this.restart);
    this.input.on('pointerdown', this.restart);
  }

  /**
   * The `Damage` header and one monospace line per table row, the whole block centred as one unit
   * (the rows are padded to equal width, so they stay aligned).
   */
  private addDamageTable(centerX: number, topY: number): void {
    const table = END_SCREEN_DAMAGE;
    const style = { fontFamily: 'monospace', color: '#ffffff' };
    this.add
      .text(centerX, topY + table.headerY, 'Damage', {
        ...style,
        fontSize: `${table.headerFontPx}px`,
      })
      .setOrigin(0.5);
    this.summary.damageRows.forEach((row, index) => {
      this.add
        .text(centerX, topY + table.firstRowY + index * table.rowHeightPx, row, {
          ...style,
          fontSize: `${table.rowFontPx}px`,
        })
        .setOrigin(0.5, 0);
    });
  }

  /**
   * The guard is load-bearing: while the test loop sleeps, Phaser replays queued key events,
   * so one Enter press can fire this twice.
   */
  private readonly restart = (): void => {
    if (this.restarting) return;
    this.restarting = true;
    this.scene.start(SCENE_KEYS.game);
  };
}
