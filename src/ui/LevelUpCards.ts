import Phaser from 'phaser';
import { LEVEL_UP_CARDS, LEVEL_UP_CONTROLS_BAR, UI_COLORS } from '../data/ui';

/** Cards of the level-up overlay: the three normal ones plus the evolution card. */
export const NORMAL_CARD_COUNT = 3;
const MAX_CARD_COUNT = NORMAL_CARD_COUNT + 1;
/** Index of the evolution card (the 4th slot). */
export const EVOLUTION_INDEX = NORMAL_CARD_COUNT;

const CARD_HEIGHT = LEVEL_UP_CARDS.height;
const NORMAL_STROKE_PX = 2;
const NORMAL_STROKE_COLOR = 0x5cff8a;
const NORMAL_EFFECT_COLOR = '#5cff8a';
const NORMAL_TITLE_COLOR = '#ffffff';
const GOLD_TEXT_COLOR = '#ffd34d';

/** Where the cards on screen are, for `state()`. */
export interface CardPlacement {
  readonly cardCount: number;
  /** Centre x of each card on screen, game px. */
  readonly cardCenters: number[];
  readonly cardWidth: number;
  readonly titleWidths: number[];
  readonly effectHeights: number[];
}

/**
 * The card slots of the level-up overlay: created once, then placed as 3 or 4 cards side by side
 * (the 4th is the gold evolution card) and filled with text. Pure presentation; picking is the
 * scene's job.
 */
export class LevelUpCards {
  private readonly rects: Phaser.GameObjects.Rectangle[] = [];
  private readonly numbers: Phaser.GameObjects.Text[] = [];
  private readonly titles: Phaser.GameObjects.Text[] = [];
  private readonly effects: Phaser.GameObjects.Text[] = [];
  private readonly centers: number[] = [];
  private count = NORMAL_CARD_COUNT;
  private width: number = LEVEL_UP_CARDS.width;

  /** Creates all four slots centred vertically; `onPick(index)` fires on a click of a shown card. */
  constructor(
    private readonly scene: Phaser.Scene,
    onPick: (index: number) => void,
  ) {
    const centerY = scene.scale.height / 2;
    for (let index = 0; index < MAX_CARD_COUNT; index++) {
      this.createSlot(index, centerY, onPick);
    }
  }

  /** Cards on screen: 3, or 4 with an evolution card. */
  get cardCount(): number {
    return this.count;
  }

  /** Where the cards on screen are and how big their texts are. Allocates: `state()` only. */
  placement(): CardPlacement {
    return {
      cardCount: this.count,
      cardCenters: this.centers.slice(0, this.count),
      cardWidth: this.width,
      titleWidths: this.titles.slice(0, this.count).map((title) => title.displayWidth),
      effectHeights: this.effects.slice(0, this.count).map((effect) => effect.displayHeight),
    };
  }

  /**
   * Places 3 or 4 cards side by side, centred on the canvas, and hides the unused slot (it also
   * stops taking clicks). The 4th slot gets the gold look while shown.
   */
  show(count: number): void {
    const hasEvolution = count === MAX_CARD_COUNT;
    this.count = count;
    this.width = hasEvolution ? LEVEL_UP_CARDS.fourCardWidth : LEVEL_UP_CARDS.width;
    const gap = hasEvolution ? LEVEL_UP_CARDS.fourCardGap : LEVEL_UP_CARDS.gap;
    const firstCenterX = this.scene.scale.width / 2 - ((count - 1) * (this.width + gap)) / 2;
    const effectWrapWidth = this.width - 2 * LEVEL_UP_CARDS.padding;
    this.centers.length = 0;
    for (let index = 0; index < MAX_CARD_COUNT; index++) {
      const isShown = index < count;
      const cardX = firstCenterX + index * (this.width + gap);
      this.centers.push(cardX);
      const rect = this.rects[index]!;
      rect.setVisible(isShown).setSize(this.width, CARD_HEIGHT).setX(cardX);
      // The input hit area was built from the first size and does not follow setSize.
      const input = rect.input;
      if (input !== null) {
        (input.hitArea as Phaser.Geom.Rectangle).setSize(this.width, CARD_HEIGHT);
        input.enabled = isShown;
      }
      this.numbers[index]!.setVisible(isShown).setX(cardX);
      this.titles[index]!.setVisible(isShown).setX(cardX);
      this.effects[index]!.setVisible(isShown).setX(cardX).setWordWrapWidth(effectWrapWidth);
    }
    this.styleEvolutionSlot(hasEvolution);
  }

  /**
   * Writes a card's text. The title takes the largest font size that fits the card's padding; at
   * the smallest size a title that is still too wide wraps onto a second line.
   */
  setText(index: number, title: string, effect: string): void {
    const text = this.titles[index]!;
    const maxWidth = this.width - 2 * LEVEL_UP_CARDS.padding;
    text.setWordWrapWidth(null);
    text.setText(title);
    let fontPx: number = LEVEL_UP_CARDS.titleFontPx;
    text.setFontSize(fontPx);
    while (text.displayWidth > maxWidth && fontPx > LEVEL_UP_CARDS.minTitleFontPx) {
      fontPx = Math.max(LEVEL_UP_CARDS.minTitleFontPx, fontPx - LEVEL_UP_CARDS.titleFontStepPx);
      text.setFontSize(fontPx);
    }
    if (text.displayWidth > maxWidth) text.setWordWrapWidth(maxWidth);
    this.effects[index]!.setText(effect);
  }

  /**
   * Red border on the three normal cards while banish is armed (they are the cards that can be
   * banished); the normal green one otherwise. The evolution card keeps its gold border.
   */
  setBanishMarked(on: boolean): void {
    const color = on ? LEVEL_UP_CONTROLS_BAR.armedCardStroke : NORMAL_STROKE_COLOR;
    for (let index = 0; index < NORMAL_CARD_COUNT; index++) {
      this.rects[index]!.setStrokeStyle(NORMAL_STROKE_PX, color);
    }
  }

  private createSlot(index: number, centerY: number, onPick: (index: number) => void): void {
    const card = this.scene.add
      .rectangle(0, centerY, LEVEL_UP_CARDS.width, CARD_HEIGHT, 0x2b2f3a, 1)
      .setStrokeStyle(NORMAL_STROKE_PX, NORMAL_STROKE_COLOR)
      .setInteractive({ useHandCursor: true });
    card.on('pointerdown', () => onPick(index));
    this.rects.push(card);
    const cardTop = centerY - CARD_HEIGHT / 2;
    this.numbers.push(
      this.scene.add
        .text(0, cardTop + 8, `${index + 1}`, {
          fontFamily: 'monospace',
          fontSize: '16px',
          color: '#9aa0b0',
        })
        .setOrigin(0.5, 0),
    );
    this.titles.push(
      this.scene.add
        .text(0, cardTop + LEVEL_UP_CARDS.titleCenterFromTop, '', {
          fontFamily: 'monospace',
          fontSize: `${LEVEL_UP_CARDS.titleFontPx}px`,
          color: NORMAL_TITLE_COLOR,
        })
        .setOrigin(0.5),
    );
    this.effects.push(
      this.scene.add
        .text(0, cardTop + LEVEL_UP_CARDS.effectTopFromTop, '', {
          fontFamily: 'monospace',
          fontSize: `${LEVEL_UP_CARDS.effectFontPx}px`,
          color: NORMAL_EFFECT_COLOR,
          align: 'center',
          wordWrap: { width: LEVEL_UP_CARDS.width - 2 * LEVEL_UP_CARDS.padding },
        })
        .setOrigin(0.5, 0),
    );
  }

  /** Gold stroke and text on the 4th slot while it shows an evolution; the normal look otherwise. */
  private styleEvolutionSlot(isEvolution: boolean): void {
    const strokePx = isEvolution ? LEVEL_UP_CARDS.evolutionStrokePx : NORMAL_STROKE_PX;
    const strokeColor = isEvolution ? UI_COLORS.cardSelected : NORMAL_STROKE_COLOR;
    this.rects[EVOLUTION_INDEX]!.setStrokeStyle(strokePx, strokeColor);
    this.titles[EVOLUTION_INDEX]!.setColor(isEvolution ? GOLD_TEXT_COLOR : NORMAL_TITLE_COLOR);
    this.effects[EVOLUTION_INDEX]!.setColor(isEvolution ? GOLD_TEXT_COLOR : NORMAL_EFFECT_COLOR);
  }
}
