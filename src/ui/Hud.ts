import Phaser from 'phaser';
import { UI_COLORS } from '../data/ui';
import {
  formatHp,
  formatKills,
  formatLoadoutRows,
  formatSlotHeader,
  hpFraction,
  pickupTimersText,
  type LoadoutEntry,
} from './rules/hudText';
import { BossBar, type BossBarInput, type BossBarSnapshot } from './BossBar';
import { formatRunTime } from '../run/rules/runSummary';

const EDGE = 16;
const HP_BAR_WIDTH = 160;
const HP_BAR_HEIGHT = 12;
const HP_BAR_TOP = 10;
const XP_BAR_HEIGHT = 8;
const XP_BAR_TOP = 48;
/** Position and size shared by each bar and its background. */
const HP_BAR = { x: EDGE, top: HP_BAR_TOP, width: HP_BAR_WIDTH, height: HP_BAR_HEIGHT };
const XP_BAR = { x: EDGE, top: XP_BAR_TOP, width: HP_BAR_WIDTH, height: XP_BAR_HEIGHT };
/** Left edge of "Lv N", right of the XP bar. */
const LEVEL_TEXT_LEFT = 184;
/** Where and how one HUD bar rectangle is drawn. */
interface BarSpec {
  x: number;
  top: number;
  width: number;
  height: number;
  color: number;
  alpha: number;
  depth: number;
}

/** Slots used out of the cap. */
export interface SlotCount {
  readonly used: number;
  readonly cap: number;
}

/** What the loadout list shows: owned entries per column and the slots used. */
export interface LoadoutView {
  readonly skills: readonly LoadoutEntry[];
  readonly passives: readonly LoadoutEntry[];
  readonly activeSlots: SlotCount;
  readonly passiveSlots: SlotCount;
}

/** Bottom-left loadout list: two columns of 14 px text, 16 px per row. */
const HUD_LIST = {
  fontSizePx: 14,
  rowHeightPx: 16,
  passivesColumnOffsetPx: 200,
  bottomMarginPx: 8,
};
/** Label of each column header. */
const SKILLS_LABEL = 'Skills';
const PASSIVES_LABEL = 'Passives';

/** The numbers the HUD is drawn from; GameScene fills one reusable object per frame. */
export interface HudValues {
  elapsedMs: number;
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  xpToNext: number;
  kills: number;
  /** Name of the stage being played. */
  stageName: string;
  /** Whole seconds left on the Awakening Potion (0 = off). */
  awakeningSeconds: number;
  /** Whole seconds left on the Battle Manual (0 = off). */
  battleManualSeconds: number;
  /** What the boss bar draws; `visible` while a stage boss is alive. */
  boss: BossBarInput;
}

/** What the HUD currently shows; read by `state().hud`. */
export interface HudSnapshot {
  time: string;
  hp: string;
  hpFraction: number;
  level: string;
  kills: string;
  /** Stage name line, under the kills. */
  stage: string;
  /** Skill rows, in slot order (no header). */
  skills: string[];
  /** Passive rows, in catalog order (no header). */
  passives: string[];
  activeSlots: SlotCount;
  passiveSlots: SlotCount;
  /** The boss bar at the top centre. */
  bossBar: BossBarSnapshot;
}

/**
 * HUD: HP bar and text, XP bar and "Lv N" under them (top-left), the boss bar (top-centre), timer, kills and stage name (top-right),
 * the skills and passives list (bottom-left). A plain class owned by GameScene (not a scene); its objects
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
    stage: '',
    skills: [],
    passives: [],
    activeSlots: { used: 0, cap: 0 },
    passiveSlots: { used: 0, cap: 0 },
    bossBar: { visible: false, name: '', hpFraction: 0, breakFraction: 0 },
  };

  private readonly hpFill: Phaser.GameObjects.Rectangle;
  private readonly hpText: Phaser.GameObjects.Text;
  private readonly xpFill: Phaser.GameObjects.Rectangle;
  private readonly levelText: Phaser.GameObjects.Text;
  private readonly timeText: Phaser.GameObjects.Text;
  private readonly killsText: Phaser.GameObjects.Text;
  private readonly stageText: Phaser.GameObjects.Text;
  private readonly pickupTimersLine: Phaser.GameObjects.Text;
  private readonly skillsText: Phaser.GameObjects.Text;
  private readonly passivesText: Phaser.GameObjects.Text;
  private readonly bossBar: BossBar;
  // Remembered inputs; sentinels differ from every real value so the first update writes all.
  private shownSecond = -1;
  private shownHpCeil = Number.NaN;
  private shownMaxHp = Number.NaN;
  private shownHpFraction = -1;
  private shownLevel = -1;
  private shownXpFraction = -1;
  private shownKills = -1;
  private shownAwakeningSeconds = -1;
  private shownBattleManualSeconds = -1;

  constructor(scene: Phaser.Scene) {
    const bar = (spec: BarSpec): Phaser.GameObjects.Rectangle =>
      scene.add
        .rectangle(spec.x, spec.top, spec.width, spec.height, spec.color, spec.alpha)
        .setOrigin(0)
        .setScrollFactor(0)
        .setDepth(spec.depth);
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

    // The natural line height (font metrics plus stroke) depends on the font, so the spacing that
    // makes rows exactly `rowHeightPx` apart is measured once from a one-line text.
    const listColumn = (x: number): Phaser.GameObjects.Text => {
      const column = text(x, scene.scale.height - HUD_LIST.bottomMarginPx, 0)
        .setOrigin(0, 1)
        .setFontSize(HUD_LIST.fontSizePx)
        .setText('Ag');
      column.setLineSpacing(HUD_LIST.rowHeightPx - column.height);
      return column.setText('');
    };

    bar({ ...HP_BAR, color: UI_COLORS.barBack, alpha: 0.5, depth: 100 });
    this.hpFill = bar({ ...HP_BAR, color: UI_COLORS.hpFill, alpha: 1, depth: 101 });
    this.hpText = text(EDGE, 26, 0);
    bar({ ...XP_BAR, color: UI_COLORS.barBack, alpha: 0.5, depth: 100 });
    this.xpFill = bar({ ...XP_BAR, color: UI_COLORS.xpFill, alpha: 1, depth: 101 });
    // Vertically centred on the XP bar.
    this.levelText = text(LEVEL_TEXT_LEFT, XP_BAR_TOP + XP_BAR_HEIGHT / 2, 0).setOrigin(0, 0.5);
    this.bossBar = new BossBar(scene);
    // The bar mutates this one object, so the snapshot stays current with no per-frame copy.
    this.shown.bossBar = this.bossBar.snapshot();
    this.timeText = text(scene.scale.width - EDGE, 8, 1);
    this.killsText = text(scene.scale.width - EDGE, 28, 1);
    this.stageText = text(scene.scale.width - EDGE, 48, 1);
    this.pickupTimersLine = text(scene.scale.width - EDGE, 68, 1);
    this.skillsText = listColumn(EDGE);
    this.passivesText = listColumn(EDGE + HUD_LIST.passivesColumnOffsetPx);
  }

  /** Per frame. Touches a game object only when its input changed (whole second, ceil(hp), level, kills, stage name, pickup timer seconds). */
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
    if (values.stageName !== this.shown.stage) {
      this.shown.stage = values.stageName;
      this.stageText.setText(values.stageName);
    }
    if (
      values.awakeningSeconds !== this.shownAwakeningSeconds ||
      values.battleManualSeconds !== this.shownBattleManualSeconds
    ) {
      this.shownAwakeningSeconds = values.awakeningSeconds;
      this.shownBattleManualSeconds = values.battleManualSeconds;
      this.pickupTimersLine.setText(
        pickupTimersText(values.awakeningSeconds, values.battleManualSeconds),
      );
    }
    if (values.kills !== this.shownKills) {
      this.shownKills = values.kills;
      this.shown.kills = formatKills(values.kills);
      this.killsText.setText(this.shown.kills);
    }
    this.bossBar.update(values.boss);
  }

  /**
   * Rewrites the two list columns: a header with the slots used, then one row per owned entry.
   * Allocates (strings, row lists): call at run start and after picks, not per frame.
   */
  showLoadout(view: LoadoutView): void {
    this.shown.skills = formatLoadoutRows(view.skills);
    this.shown.passives = formatLoadoutRows(view.passives);
    this.shown.activeSlots = { used: view.activeSlots.used, cap: view.activeSlots.cap };
    this.shown.passiveSlots = { used: view.passiveSlots.used, cap: view.passiveSlots.cap };
    this.skillsText.setText(
      [
        formatSlotHeader(SKILLS_LABEL, view.activeSlots.used, view.activeSlots.cap),
        ...this.shown.skills,
      ].join('\n'),
    );
    this.passivesText.setText(
      [
        formatSlotHeader(PASSIVES_LABEL, view.passiveSlots.used, view.passiveSlots.cap),
        ...this.shown.passives,
      ].join('\n'),
    );
  }
}
