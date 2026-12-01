import Phaser from 'phaser';
import { UI_COLORS } from '../data/ui';
import { UPGRADES } from '../data/upgrades';
import {
  formatHp,
  formatKills,
  formatEvolutionLine,
  formatLoadout,
  hpFraction,
  type LoadoutEntry,
} from './rules/hudText';
import { formatRunTime } from '../run/rules/runSummary';

const XP_BAR_WIDTH = 300;
const BAR_HEIGHT = 12;
const BAR_TOP = 10;
const HP_BAR_WIDTH = 160;
const EDGE = 16;

/** The numbers the HUD is drawn from; GameScene fills one reusable object per frame. */
export interface HudValues {
  elapsedMs: number;
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  xpToNext: number;
  kills: number;
}

/** What the HUD currently shows; read by `state().hud`. */
export interface HudSnapshot {
  time: string;
  hp: string;
  hpFraction: number;
  level: string;
  kills: string;
  skills: string;
  passives: string;
}

/**
 * HUD: HP bar and text (top-left), XP bar and "Lv N" (top-centre), timer and kills (top-right),
 * skills and passives (bottom-left). A plain class owned by GameScene (not a scene); its objects
 * live in the Game scene and are rebuilt on every restart. Texts are rewritten only when their
 * input changed, so most frames build no strings.
 */
export class Hud {
  /** Live snapshot of the shown values; every field is written by the first `update`. */
  readonly shown: HudSnapshot = {
    time: '',
    hp: '',
    hpFraction: -1,
    level: '',
    kills: '',
    skills: '',
    passives: '',
  };

  private readonly hpFill: Phaser.GameObjects.Rectangle;
  private readonly hpText: Phaser.GameObjects.Text;
  private readonly xpFill: Phaser.GameObjects.Rectangle;
  private readonly levelText: Phaser.GameObjects.Text;
  private readonly timeText: Phaser.GameObjects.Text;
  private readonly killsText: Phaser.GameObjects.Text;
  private readonly skillsText: Phaser.GameObjects.Text;
  private readonly passivesText: Phaser.GameObjects.Text;
  // Remembered inputs; sentinels differ from every real value so the first update writes all.
  private shownSecond = -1;
  private shownHpCeil = Number.NaN;
  private shownMaxHp = Number.NaN;
  private shownHpFraction = -1;
  private shownLevel = -1;
  private shownXpFraction = -1;
  private shownKills = -1;

  constructor(scene: Phaser.Scene) {
    const xpLeft = (scene.scale.width - XP_BAR_WIDTH) / 2;
    const bar = (
      x: number,
      width: number,
      color: number,
      alpha: number,
      depth: number,
    ): Phaser.GameObjects.Rectangle =>
      scene.add
        .rectangle(x, BAR_TOP, width, BAR_HEIGHT, color, alpha)
        .setOrigin(0)
        .setScrollFactor(0)
        .setDepth(depth);
    const text = (x: number, y: number, originX: number): Phaser.GameObjects.Text =>
      scene.add
        .text(x, y, '', {
          fontFamily: 'monospace',
          fontSize: '16px',
          color: '#ffffff',
          stroke: '#000000',
          strokeThickness: 3,
        })
        .setOrigin(originX, 0)
        .setScrollFactor(0)
        .setDepth(101);

    bar(EDGE, HP_BAR_WIDTH, UI_COLORS.barBack, 0.5, 100);
    this.hpFill = bar(EDGE, HP_BAR_WIDTH, UI_COLORS.hpFill, 1, 101);
    this.hpText = text(EDGE, 26, 0);
    bar(xpLeft, XP_BAR_WIDTH, UI_COLORS.barBack, 0.5, 100);
    this.xpFill = bar(xpLeft, XP_BAR_WIDTH, UI_COLORS.xpFill, 1, 101);
    this.levelText = text(xpLeft - 10, BAR_TOP - 2, 1);
    this.timeText = text(scene.scale.width - EDGE, 8, 1);
    this.killsText = text(scene.scale.width - EDGE, 28, 1);
    this.skillsText = text(EDGE, scene.scale.height - 44, 0);
    this.passivesText = text(EDGE, scene.scale.height - 24, 0);
  }

  /** Per frame. Touches a game object only when its input changed (whole second, ceil(hp), level, kills). */
  update(values: Readonly<HudValues>): void {
    const second = Math.floor(values.elapsedMs / 1000);
    if (second !== this.shownSecond) {
      this.shownSecond = second;
      this.shown.time = formatRunTime(values.elapsedMs);
      this.timeText.setText(this.shown.time);
    }
    const hpCeil = Math.ceil(values.hp);
    if (hpCeil !== this.shownHpCeil || values.maxHp !== this.shownMaxHp) {
      this.shownHpCeil = hpCeil;
      this.shownMaxHp = values.maxHp;
      this.shown.hp = formatHp(values.hp, values.maxHp);
      this.hpText.setText(this.shown.hp);
    }
    const fraction = hpFraction(values.hp, values.maxHp);
    if (fraction !== this.shownHpFraction) {
      this.shownHpFraction = fraction;
      this.shown.hpFraction = fraction;
      this.hpFill.setScale(fraction, 1);
    }
    const xpFraction = values.xp / values.xpToNext;
    if (xpFraction !== this.shownXpFraction) {
      this.shownXpFraction = xpFraction;
      this.xpFill.setScale(xpFraction, 1);
    }
    if (values.level !== this.shownLevel) {
      this.shownLevel = values.level;
      this.shown.level = `Lv ${values.level}`;
      this.levelText.setText(this.shown.level);
    }
    if (values.kills !== this.shownKills) {
      this.shownKills = values.kills;
      this.shown.kills = formatKills(values.kills);
      this.killsText.setText(this.shown.kills);
    }
  }

  /**
   * Rewrites the skills and passives lines from the owned levels (by upgrade id), in catalog
   * order, then the owned evolutions by name after the passives; an empty passives line is hidden. Allocates (strings, entry lists): call at run start and
   * after picks, not per frame.
   */
  showLoadout(
    skillLevels: Readonly<Record<string, number>>,
    passiveLevels: Readonly<Record<string, number>>,
    evolutionNames: readonly string[],
  ): void {
    const skillEntries: LoadoutEntry[] = [];
    const passiveEntries: LoadoutEntry[] = [];
    for (const upgrade of UPGRADES) {
      if (upgrade.kind === 'skill') {
        skillEntries.push({ name: upgrade.name, level: skillLevels[upgrade.id] ?? 0 });
      } else {
        passiveEntries.push({ name: upgrade.name, level: passiveLevels[upgrade.id] ?? 0 });
      }
    }
    this.shown.skills = formatLoadout(skillEntries);
    // Owned evolutions follow the passives by name, with no level.
    const passiveLine = formatLoadout(passiveEntries);
    this.shown.passives = formatEvolutionLine(passiveLine, evolutionNames);
    this.skillsText.setText(this.shown.skills);
    this.passivesText.setText(this.shown.passives);
  }
}
