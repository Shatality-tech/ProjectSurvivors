import Phaser from 'phaser';
import type { RunOutcome } from '../run/rules/runOutcome';
import { formatRunTime, type RunSummary } from '../run/rules/runSummary';
import { SCENE_KEYS } from '../shared/sceneKeys';

/** Title per way the run can end. */
const OUTCOME_TITLES: Readonly<Record<RunOutcome, string>> = {
  won: 'Victory',
  timeUp: "Time's up",
  died: 'Game Over',
};

/** Overlay shown over the frozen (paused) Game scene when the run ends (victory, time up or death). Restarts the run. */
export class GameOverScene extends Phaser.Scene {
  private summary: RunSummary = {
    timeMs: 0,
    kills: 0,
    level: 1,
    outcome: 'died',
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
    const centerY = this.scale.height / 2;
    this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, 0x000000, 0.6)
      .setOrigin(0)
      .setScrollFactor(0);
    const addLine = (y: number, text: string, fontSize: number): void => {
      this.add
        .text(centerX, centerY + y, text, {
          fontFamily: 'monospace',
          fontSize: `${fontSize}px`,
          color: '#ffffff',
        })
        .setOrigin(0.5);
    };
    addLine(-90, OUTCOME_TITLES[this.summary.outcome], 48);
    addLine(-20, `Time ${formatRunTime(this.summary.timeMs)}`, 24);
    addLine(15, `Kills ${this.summary.kills}`, 24);
    addLine(50, `Level ${this.summary.level}`, 24);
    addLine(110, 'Press Enter or click to restart', 20);

    const keyboard = this.input.keyboard!;
    keyboard.on('keydown-ENTER', this.restart);
    keyboard.on('keydown-SPACE', this.restart);
    this.input.on('pointerdown', this.restart);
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
