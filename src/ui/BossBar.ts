import type Phaser from 'phaser';
import { UI_COLORS } from '../data/ui';

const BAR_WIDTH = 300;
const HP_BAR_HEIGHT = 12;
const HP_BAR_TOP = 10;
const BREAK_BAR_HEIGHT = 5;
const BREAK_BAR_TOP = 24;
const NAME_TOP = 32;
const NAME_FONT_SIZE = '14px';
const BAR_DEPTH = 100;

/** What the boss bar currently shows; read by `state().hud.bossBar`. */
export interface BossBarSnapshot {
  visible: boolean;
  name: string;
  hpFraction: number;
  breakFraction: number;
}

/** What the boss bar is drawn from; one object is reused every frame. */
export interface BossBarInput {
  visible: boolean;
  name: string;
  /** Boss HP, 0..1. */
  hpFraction: number;
  /** Break bar, 0..1 (time left of the break while broken). */
  breakFraction: number;
  /** The boss is broken: the break bar is white. */
  broken: boolean;
}

/** Where and how one bar rectangle is drawn. */
interface BarSpec {
  top: number;
  height: number;
  color: number;
  alpha: number;
  depth: number;
}

/**
 * The boss HUD bar at the top centre: HP bar, break bar and the boss name. Render only. Objects
 * are touched only when an input changed, so a steady frame does no work.
 */
export class BossBar {
  private readonly shown: BossBarSnapshot = {
    visible: false,
    name: '',
    hpFraction: 0,
    breakFraction: 0,
  };
  private readonly hpBack: Phaser.GameObjects.Rectangle;
  private readonly hpFill: Phaser.GameObjects.Rectangle;
  private readonly breakBack: Phaser.GameObjects.Rectangle;
  private readonly breakFill: Phaser.GameObjects.Rectangle;
  private readonly nameText: Phaser.GameObjects.Text;
  private shownBroken = false;
  // NaN differs from every input, so the first update after a hide always writes the fills.
  private lastHpFraction = Number.NaN;
  private lastBreakFraction = Number.NaN;

  constructor(scene: Phaser.Scene) {
    const left = (scene.scale.width - BAR_WIDTH) / 2;
    const bar = (spec: BarSpec): Phaser.GameObjects.Rectangle =>
      scene.add
        .rectangle(left, spec.top, BAR_WIDTH, spec.height, spec.color, spec.alpha)
        .setOrigin(0)
        .setScrollFactor(0)
        .setDepth(spec.depth)
        .setVisible(false);
    this.hpBack = bar({
      top: HP_BAR_TOP,
      height: HP_BAR_HEIGHT,
      color: UI_COLORS.barBack,
      alpha: 0.5,
      depth: BAR_DEPTH,
    });
    this.hpFill = bar({
      top: HP_BAR_TOP,
      height: HP_BAR_HEIGHT,
      color: UI_COLORS.bossHp,
      alpha: 1,
      depth: BAR_DEPTH + 1,
    }).setScale(0, 1);
    this.breakBack = bar({
      top: BREAK_BAR_TOP,
      height: BREAK_BAR_HEIGHT,
      color: UI_COLORS.barBack,
      alpha: 0.5,
      depth: BAR_DEPTH,
    });
    this.breakFill = bar({
      top: BREAK_BAR_TOP,
      height: BREAK_BAR_HEIGHT,
      color: UI_COLORS.breakFill,
      alpha: 1,
      depth: BAR_DEPTH + 1,
    }).setScale(0, 1);
    this.nameText = scene.add
      .text(scene.scale.width / 2, NAME_TOP, '', {
        fontFamily: 'monospace',
        fontSize: NAME_FONT_SIZE,
        color: '#ffffff',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(BAR_DEPTH + 1)
      .setVisible(false);
  }

  /**
   * Per frame. While hidden the name and fractions read as empty. `input.broken` turns the break
   * bar white (it then drains from full to empty over the break).
   */
  update(input: Readonly<BossBarInput>): void {
    const shown = this.shown;
    if (!input.visible) {
      if (shown.visible) this.hide();
      return;
    }
    if (!shown.visible) {
      shown.visible = true;
      this.hpBack.setVisible(true);
      this.hpFill.setVisible(true);
      this.breakBack.setVisible(true);
      this.breakFill.setVisible(true);
      this.nameText.setVisible(true);
    }
    if (input.name !== shown.name) {
      shown.name = input.name;
      this.nameText.setText(input.name);
    }
    if (input.hpFraction !== this.lastHpFraction) {
      this.lastHpFraction = input.hpFraction;
      this.hpFill.setScale(input.hpFraction, 1);
      shown.hpFraction = this.hpFill.scaleX;
    }
    if (input.breakFraction !== this.lastBreakFraction) {
      this.lastBreakFraction = input.breakFraction;
      this.breakFill.setScale(input.breakFraction, 1);
      shown.breakFraction = this.breakFill.scaleX;
    }
    if (input.broken !== this.shownBroken) {
      this.shownBroken = input.broken;
      this.breakFill.setFillStyle(input.broken ? UI_COLORS.breakBroken : UI_COLORS.breakFill, 1);
    }
  }

  /** The values drawn now (the fill rectangles' scale; a live object, copy it before keeping it). */
  snapshot(): BossBarSnapshot {
    return this.shown;
  }

  private hide(): void {
    const shown = this.shown;
    shown.visible = false;
    shown.name = '';
    shown.hpFraction = 0;
    shown.breakFraction = 0;
    this.lastHpFraction = Number.NaN;
    this.lastBreakFraction = Number.NaN;
    this.hpFill.setScale(0, 1);
    this.breakFill.setScale(0, 1);
    this.hpBack.setVisible(false);
    this.hpFill.setVisible(false);
    this.breakBack.setVisible(false);
    this.breakFill.setVisible(false);
    this.nameText.setVisible(false);
  }
}
