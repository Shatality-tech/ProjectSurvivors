import Phaser from 'phaser';
import { PASSIVES } from '../data/passives';
import { LEVEL_UP_CARDS } from '../data/ui';
import { HEAL, findUpgrade } from '../data/upgrades';
import { SKILLS } from '../data/skills';
import { describeLevelStep } from '../skills/rules/skillEffects';
import { HEAL_ID, type UpgradeChoice } from '../progression/rules/upgradePicks';
import type { GameScene } from '../run/GameScene';
import { SCENE_KEYS } from '../shared/sceneKeys';

const CARD_COUNT = 3;
const CARD_WIDTH = LEVEL_UP_CARDS.width;
const CARD_HEIGHT = LEVEL_UP_CARDS.height;
const CARD_GAP = LEVEL_UP_CARDS.gap;

/** Display sizes of the card texts, for `state()` (px). */
export interface LevelUpLayout {
  readonly cardWidth: number;
  readonly cardHeight: number;
  readonly padding: number;
  readonly titleWidths: number[];
  readonly effectHeights: number[];
}

/**
 * Title and effect text for one card. A skill at level 1 is a new skill ("Sight (new)" + what it
 * does); higher levels and passives read "Name Lv N" + the effect of that step.
 */
function describeChoice(choice: UpgradeChoice): { title: string; effect: string } {
  if (choice.id === HEAL_ID) return { title: HEAL.name, effect: `+${HEAL.amount} HP` };
  const upgrade = findUpgrade(choice.id);
  if (upgrade === undefined) return { title: choice.id, effect: '' };
  if (upgrade.kind === 'passive') {
    return {
      title: `${upgrade.name} Lv ${choice.level}`,
      effect: PASSIVES[upgrade.id].effect,
    };
  }
  const def = SKILLS[upgrade.id];
  const title = choice.level === 1 ? `${def.name} (new)` : `${def.name} Lv ${choice.level}`;
  return { title, effect: describeLevelStep(def, choice.level) };
}

/** Overlay over the paused run: three upgrade cards, picked with keys 1/2/3 or a click. */
export class LevelUpScene extends Phaser.Scene {
  private cardTitles: Phaser.GameObjects.Text[] = [];
  private cardEffects: Phaser.GameObjects.Text[] = [];
  private heading!: Phaser.GameObjects.Text;
  private pickedThisFrame = false;

  constructor() {
    super(SCENE_KEYS.levelUp);
  }

  create(): void {
    this.cardTitles = [];
    this.cardEffects = [];
    this.pickedThisFrame = false;
    const centerX = this.scale.width / 2;
    const centerY = this.scale.height / 2;
    this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, 0x000000, 0.6)
      .setOrigin(0)
      .setScrollFactor(0);
    this.heading = this.add
      .text(centerX, centerY - 150, '', {
        fontFamily: 'monospace',
        fontSize: '40px',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    const firstCardX = centerX - (CARD_WIDTH + CARD_GAP);
    for (let index = 0; index < CARD_COUNT; index++) {
      const cardX = firstCardX + index * (CARD_WIDTH + CARD_GAP);
      const card = this.add
        .rectangle(cardX, centerY, CARD_WIDTH, CARD_HEIGHT, 0x2b2f3a, 1)
        .setStrokeStyle(2, 0x5cff8a)
        .setInteractive({ useHandCursor: true });
      card.on('pointerdown', () => this.pick(index));
      const cardTop = centerY - CARD_HEIGHT / 2;
      this.add
        .text(cardX, cardTop + 8, `${index + 1}`, {
          fontFamily: 'monospace',
          fontSize: '16px',
          color: '#9aa0b0',
        })
        .setOrigin(0.5, 0);
      this.cardTitles.push(
        this.add
          .text(cardX, cardTop + LEVEL_UP_CARDS.titleCenterFromTop, '', {
            fontFamily: 'monospace',
            fontSize: `${LEVEL_UP_CARDS.titleFontPx}px`,
            color: '#ffffff',
          })
          .setOrigin(0.5),
      );
      this.cardEffects.push(
        this.add
          .text(cardX, cardTop + LEVEL_UP_CARDS.effectTopFromTop, '', {
            fontFamily: 'monospace',
            fontSize: `${LEVEL_UP_CARDS.effectFontPx}px`,
            color: '#5cff8a',
            align: 'center',
            wordWrap: { width: CARD_WIDTH - 2 * LEVEL_UP_CARDS.padding },
          })
          .setOrigin(0.5, 0),
      );
    }

    const keyboard = this.input.keyboard!;
    keyboard.on('keydown-ONE', this.pickFirst);
    keyboard.on('keydown-TWO', this.pickSecond);
    keyboard.on('keydown-THREE', this.pickThird);

    const gameEvents = this.gameScene().events;
    gameEvents.on('choices-changed', this.redraw);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      gameEvents.off('choices-changed', this.redraw);
    });
    this.redraw();
  }

  /**
   * Display sizes of the card texts (what the player sees). Allocates: `state()` only. Read by
   * the test API while the overlay is open.
   */
  layout(): LevelUpLayout {
    return {
      cardWidth: CARD_WIDTH,
      cardHeight: CARD_HEIGHT,
      padding: LEVEL_UP_CARDS.padding,
      titleWidths: this.cardTitles.map((title) => title.displayWidth),
      effectHeights: this.cardEffects.map((effect) => effect.displayHeight),
    };
  }

  override update(): void {
    this.pickedThisFrame = false;
  }

  private gameScene(): GameScene {
    return this.scene.get(SCENE_KEYS.game) as GameScene;
  }

  private readonly redraw = (): void => {
    const game = this.gameScene();
    const choices = game.progression.choices;
    // The level being resolved: with several pending level-ups, game.level is already the final one.
    this.heading.setText(`Level ${game.level - game.progression.pendingLevelUps + 1}`);
    for (let index = 0; index < CARD_COUNT; index++) {
      const choice = choices[index];
      if (choice === undefined) continue;
      const { title, effect } = describeChoice(choice);
      this.fitTitle(this.cardTitles[index]!, title);
      this.cardEffects[index]!.setText(effect);
    }
  };

  /**
   * Sets the title at the largest font size that fits inside the card's padding; at the smallest
   * size a title that is still too wide wraps onto a second line.
   */
  private fitTitle(text: Phaser.GameObjects.Text, title: string): void {
    const maxWidth = CARD_WIDTH - 2 * LEVEL_UP_CARDS.padding;
    text.setWordWrapWidth(null);
    text.setText(title);
    let fontPx: number = LEVEL_UP_CARDS.titleFontPx;
    text.setFontSize(fontPx);
    while (text.displayWidth > maxWidth && fontPx > LEVEL_UP_CARDS.minTitleFontPx) {
      fontPx = Math.max(LEVEL_UP_CARDS.minTitleFontPx, fontPx - LEVEL_UP_CARDS.titleFontStepPx);
      text.setFontSize(fontPx);
    }
    if (text.displayWidth > maxWidth) text.setWordWrapWidth(maxWidth);
  }

  // Holding a key auto-repeats keydown; a repeat must not spend the next level-up's pick.
  private readonly pickFirst = (event: KeyboardEvent): void => {
    if (!event.repeat) this.pick(0);
  };
  private readonly pickSecond = (event: KeyboardEvent): void => {
    if (!event.repeat) this.pick(1);
  };
  private readonly pickThird = (event: KeyboardEvent): void => {
    if (!event.repeat) this.pick(2);
  };

  /**
   * Both guards are load-bearing. Phaser replays queued key events while the test loop sleeps and
   * this scene lives until the next step after the last pick, so a replayed key must neither throw
   * (reason is no longer 'levelUp') nor spend a second level-up (one pick per frame).
   */
  private pick(index: number): void {
    const game = this.gameScene();
    if (game.pauseState.reason !== 'levelUp') return;
    if (this.pickedThisFrame) return;
    this.pickedThisFrame = true;
    game.chooseUpgrade(index);
  }
}
