import type Phaser from 'phaser';
import { CHARACTERS, type CharacterPick } from '../data/characters';
import { SKILLS } from '../data/skills';
import { STAT_PER_POINT, STAT_STEP } from '../data/stats';
import { NO_STAT_EFFECTS, statEffects } from '../progression/rules/stats';
import { MENU_CARDS, UI_COLORS } from '../data/ui';
import { CHARACTER_TEXTURE_KEYS } from '../shared/textureKeys';

const CARD_FONT = 'monospace';
const IDLE_STROKE_WIDTH = 2;
const IDLE_STROKE_COLOR = 0x6a7388;
const SELECTED_STROKE_WIDTH = 4;
/** Drawn size of the character sprite on its card, px. */
const SPRITE_SIZE = 32;

/**
 * One class card on the start menu: a panel with the character's sprite, name, stats and starting
 * skill, or a dimmed "Coming soon" panel for a locked class. Phaser objects stay inside the card;
 * the menu only asks it to highlight or to call back when clicked.
 */
export class CharacterCard {
  private readonly panel: Phaser.GameObjects.Rectangle;

  /**
   * Draws the card centred at (`centerX`, `MENU_CARDS.y`). `onClick` is called for unlocked cards
   * only; locked cards are dimmed and not interactive.
   */
  constructor(scene: Phaser.Scene, pick: CharacterPick, centerX: number, onClick: () => void) {
    const centerY = MENU_CARDS.y;
    this.panel = scene.add
      .rectangle(centerX, centerY, MENU_CARDS.width, MENU_CARDS.height, UI_COLORS.cardFill)
      .setStrokeStyle(IDLE_STROKE_WIDTH, IDLE_STROKE_COLOR);
    this.addText(scene, centerX, centerY - 48, pick.name, '20px', '#ffffff');
    if (pick.character === null) {
      this.addText(scene, centerX, centerY + 4, 'Coming soon', '16px', '#b0b4c0');
      this.dim(scene, centerX, centerY);
      return;
    }
    const character = CHARACTERS[pick.character];
    scene.add
      .image(centerX, centerY - 8, CHARACTER_TEXTURE_KEYS[character.id])
      .setDisplaySize(SPRITE_SIZE, SPRITE_SIZE);
    // The run's starting values: the class numbers plus what its base stats give.
    const effects =
      character.baseStats === null
        ? NO_STAT_EFFECTS
        : statEffects(character.baseStats, STAT_PER_POINT, character.statBonus, STAT_STEP);
    const hp = character.stats.maxHp + effects.maxHpAdd;
    const speed = Math.round(character.stats.speed * (1 + effects.moveSpeedBonus));
    const statsLine = `HP ${hp} · Speed ${speed}`;
    this.addText(scene, centerX, centerY + 28, statsLine, '13px', '#d8dce8');
    const skillLine = `★ ${SKILLS[character.startingSkill].name}`;
    this.addText(scene, centerX, centerY + 50, skillLine, '15px', '#ffd9a0');
    this.panel.setInteractive({ useHandCursor: true });
    this.panel.on('pointerdown', onClick);
  }

  /** Thick bright stroke while this card is the highlighted one. */
  setSelected(isSelected: boolean): void {
    if (isSelected) this.panel.setStrokeStyle(SELECTED_STROKE_WIDTH, UI_COLORS.cardSelected);
    else this.panel.setStrokeStyle(IDLE_STROKE_WIDTH, IDLE_STROKE_COLOR);
  }

  /** Dims a locked card with a translucent overlay, so the texts above it need no alpha of their own. */
  private dim(scene: Phaser.Scene, centerX: number, centerY: number): void {
    scene.add
      .rectangle(centerX, centerY, MENU_CARDS.width, MENU_CARDS.height, 0x000000)
      .setAlpha(1 - UI_COLORS.cardLockedAlpha);
  }

  private addText(
    scene: Phaser.Scene,
    x: number,
    y: number,
    content: string,
    fontSize: string,
    color: string,
  ): void {
    scene.add.text(x, y, content, { fontFamily: CARD_FONT, fontSize, color }).setOrigin(0.5);
  }
}
