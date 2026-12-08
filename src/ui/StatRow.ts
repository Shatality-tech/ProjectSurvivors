import Phaser from 'phaser';
import { STAT_KEY_NAMES, STAT_ROW } from '../data/stats';
import type { GameScene } from '../run/GameScene';
import { STAT_IDS, type StatId, type StatValues } from '../progression/rules/stats';
import { formatPoints, formatStatCost, formatStatLabel } from './rules/statText';

/** A rectangle in game px (top-left corner). */
export interface RowRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** One stat button as `state()` reports it. */
export interface StatButtonState extends RowRect {
  readonly id: StatId;
  readonly label: string;
  readonly enabled: boolean;
}

/** The whole row as `state()` reports it. */
export interface StatRowState {
  readonly points: number;
  readonly buttons: StatButtonState[];
  /** Smallest rectangle holding the points line and all buttons. */
  readonly bounds: RowRect;
}

/** The parts of one stat button. */
interface StatButton {
  readonly id: StatId;
  readonly panel: Phaser.GameObjects.Rectangle;
  readonly label: Phaser.GameObjects.Text;
  readonly cost: Phaser.GameObjects.Text;
  enabled: boolean;
}

const ROW_WIDTH = STAT_IDS.length * STAT_ROW.buttonWidth + (STAT_IDS.length - 1) * STAT_ROW.gapPx;

/**
 * The stat row under the level-up cards: a `Points: N` line and six buttons (`STR 5` with the next
 * cost below), on a dark band that hides the HUD lists below. A button the player can't afford is
 * dimmed and takes no clicks. It also owns the stat keys 5-0 and redraws itself on the game's
 * `stats-changed` event; the game decides what a spend does (`GameScene.spendStat`).
 */
export class StatRow {
  private readonly band: Phaser.GameObjects.Rectangle;
  private readonly pointsText: Phaser.GameObjects.Text;
  private readonly buttons: StatButton[] = [];
  private shownPoints = 0;
  /** True while the row is hidden (a chest pick): `snapshot` then reports every button disabled. */
  private hidden = false;
  private readonly left: number;
  /** `timeStamp` of the last key event that spent, per stat: a replayed event spends only once. */
  private readonly lastSpentStamp: number[] = STAT_IDS.map(() => -1);

  constructor(
    scene: Phaser.Scene,
    private readonly game: GameScene,
  ) {
    const centerX = scene.scale.width / 2;
    this.left = centerX - ROW_WIDTH / 2;
    const bandTop = STAT_ROW.pointsY - STAT_ROW.bandMarginAbovePx;
    this.band = scene.add
      .rectangle(
        0,
        bandTop,
        scene.scale.width,
        scene.scale.height - bandTop,
        0x000000,
        STAT_ROW.bandAlpha,
      )
      .setOrigin(0);
    this.pointsText = scene.add
      .text(centerX, STAT_ROW.pointsY, '', {
        fontFamily: 'monospace',
        fontSize: `${STAT_ROW.pointsFontPx}px`,
        color: STAT_ROW.enabledColor,
      })
      .setOrigin(0.5);
    STAT_IDS.forEach((id, index) => {
      const x = this.left + index * (STAT_ROW.buttonWidth + STAT_ROW.gapPx);
      const centerOfButton = x + STAT_ROW.buttonWidth / 2;
      const top = STAT_ROW.buttonCenterY - STAT_ROW.buttonHeight / 2;
      const panel = scene.add
        .rectangle(
          centerOfButton,
          STAT_ROW.buttonCenterY,
          STAT_ROW.buttonWidth,
          STAT_ROW.buttonHeight,
        )
        .setStrokeStyle(2, STAT_ROW.strokeColor)
        .setInteractive({ useHandCursor: true });
      panel.on('pointerdown', () => this.spend(id));
      const label = scene.add
        .text(centerOfButton, top + 12, '', {
          fontFamily: 'monospace',
          fontSize: `${STAT_ROW.labelFontPx}px`,
          color: STAT_ROW.enabledColor,
        })
        .setOrigin(0.5);
      const cost = scene.add
        .text(centerOfButton, top + 32, '', {
          fontFamily: 'monospace',
          fontSize: `${STAT_ROW.costFontPx}px`,
          color: STAT_ROW.enabledColor,
        })
        .setOrigin(0.5);
      this.buttons.push({ id, panel, label, cost, enabled: true });
    });
    this.bindKeys(scene);
    this.refresh();
  }

  /**
   * Shows or hides the whole row (hidden during a treasure-chest pick, which grants no stat
   * point). Invisible objects take no clicks; the keys are refused by `GameScene.spendStat`.
   */
  setVisible(visible: boolean): void {
    this.hidden = !visible;
    this.band.setVisible(visible);
    this.pointsText.setVisible(visible);
    for (const button of this.buttons) {
      button.panel.setVisible(visible);
      button.label.setVisible(visible);
      button.cost.setVisible(visible);
    }
  }

  /** Redraws from the game's stats (called when points or values change). */
  refresh = (): void => {
    const { stats } = this.game;
    if (stats.values === null) return;
    this.update(stats.points, stats.values, (id) => stats.nextCost(id));
  };

  /**
   * Same guard as a card pick: nothing unless a level-up is open (a key replayed after the closing
   * pick is ignored). Spending is not the frame's card action.
   */
  private spend(id: StatId): void {
    if (this.game.pauseState.reason !== 'levelUp') return;
    this.game.spendStat(id);
  }

  /**
   * Keys 5-0. One spend per physical press: auto-repeat is ignored, and so is a key event whose
   * `timeStamp` already spent (Phaser can replay queued key events while the test loop sleeps).
   */
  private bindKeys(scene: Phaser.Scene): void {
    const keyboard = scene.input.keyboard!;
    STAT_IDS.forEach((id, index) => {
      const onKey = (event: KeyboardEvent): void => {
        if (event.repeat || event.timeStamp === this.lastSpentStamp[index]) return;
        this.lastSpentStamp[index] = event.timeStamp;
        this.spend(id);
      };
      keyboard.on('keydown-' + STAT_KEY_NAMES[index], onKey);
    });
    this.game.events.on('stats-changed', this.refresh);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off('stats-changed', this.refresh);
    });
  }

  /** Writes the points, labels and costs and dims what can't be afforded; `nextCost` is null at the maximum. */
  private update(
    points: number,
    values: StatValues,
    nextCost: (id: StatId) => number | null,
  ): void {
    this.shownPoints = points;
    this.pointsText.setText(formatPoints(points));
    for (const button of this.buttons) {
      const cost = nextCost(button.id);
      button.enabled = cost !== null && cost <= points;
      button.label.setText(formatStatLabel(button.id, values[button.id]));
      button.cost.setText(cost === null ? '' : formatStatCost(cost));
      const textColor = button.enabled ? STAT_ROW.enabledColor : STAT_ROW.disabledColor;
      button.label.setColor(textColor);
      button.cost.setColor(textColor);
      button.panel.setFillStyle(button.enabled ? STAT_ROW.fillColor : STAT_ROW.disabledFillColor);
      if (button.enabled) button.panel.setInteractive({ useHandCursor: true });
      else button.panel.disableInteractive();
    }
  }

  /** Points, labels, enabled flags and rectangles, for `state()`. Allocates: `state()` only. */
  snapshot(): StatRowState {
    const top = STAT_ROW.buttonCenterY - STAT_ROW.buttonHeight / 2;
    const buttons = this.buttons.map((button, index) => ({
      id: button.id,
      label: button.label.text,
      enabled: button.enabled && !this.hidden,
      x: this.left + index * (STAT_ROW.buttonWidth + STAT_ROW.gapPx),
      y: top,
      width: STAT_ROW.buttonWidth,
      height: STAT_ROW.buttonHeight,
    }));
    const boundsTop = this.pointsText.y - this.pointsText.height / 2;
    return {
      points: this.shownPoints,
      buttons,
      bounds: {
        x: this.left,
        y: boundsTop,
        width: ROW_WIDTH,
        height: top + STAT_ROW.buttonHeight - boundsTop,
      },
    };
  }
}
