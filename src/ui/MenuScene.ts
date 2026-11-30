import Phaser from 'phaser';
import { CHARACTER_PICKS, DEFAULT_PICK_INDEX } from '../data/characters';
import { MENU_CARDS, MENU_START_BUTTON, UI_COLORS } from '../data/ui';
import { getAudio } from '../audio/AudioDirector';
import { chooseCharacter } from '../shared/characterChoice';
import { SCENE_KEYS } from '../shared/sceneKeys';
import { CharacterCard } from './CharacterCard';
import { nextUnlockedIndex } from './rules/characterPick';

/**
 * Start menu: title, one card per class, Start button and a hint. Click an unlocked card or press
 * Left/Right (A/D) to highlight a class; Start (button click, Enter or Space) begins the run with
 * it. Each of those is a user gesture, which also unlocks Phaser's WebAudio on its own.
 */
export class MenuScene extends Phaser.Scene {
  /** Index into `CHARACTER_PICKS` of the highlighted card; read by the test API. */
  selectedIndex = DEFAULT_PICK_INDEX;

  private starting = false;
  private cards: CharacterCard[] = [];

  constructor() {
    super(SCENE_KEYS.menu);
  }

  create(): void {
    this.starting = false;
    this.selectedIndex = DEFAULT_PICK_INDEX;
    getAudio().playMusic('menu');
    const centerX = this.scale.width / 2;
    this.add
      .text(centerX, 70, 'Project Survivors', {
        fontFamily: 'monospace',
        fontSize: '48px',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    this.createCards();
    this.createStartButton();
    this.addHint(centerX, 380, 'WASD / arrows to move · Esc to pause · M: mute');
    this.addHint(centerX, 410, 'Left / Right: choose class');

    const keyboard = this.input.keyboard!;
    keyboard.on('keydown-ENTER', this.onStartKey);
    keyboard.on('keydown-SPACE', this.onStartKey);
    keyboard.on('keydown-LEFT', this.onLeft);
    keyboard.on('keydown-A', this.onLeft);
    keyboard.on('keydown-RIGHT', this.onRight);
    keyboard.on('keydown-D', this.onRight);
    // The scene's keyboard plugin outlives a restart, so remove our listeners on SHUTDOWN.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      keyboard.off('keydown-ENTER', this.onStartKey);
      keyboard.off('keydown-SPACE', this.onStartKey);
      keyboard.off('keydown-LEFT', this.onLeft);
      keyboard.off('keydown-A', this.onLeft);
      keyboard.off('keydown-RIGHT', this.onRight);
      keyboard.off('keydown-D', this.onRight);
    });
  }

  private createCards(): void {
    const firstCenterX =
      this.scale.width / 2 - ((CHARACTER_PICKS.length - 1) * MENU_CARDS.spacing) / 2;
    this.cards = [];
    for (let index = 0; index < CHARACTER_PICKS.length; index++) {
      const centerX = firstCenterX + index * MENU_CARDS.spacing;
      const onClick = (): void => this.select(index);
      this.cards.push(new CharacterCard(this, CHARACTER_PICKS[index]!, centerX, onClick));
    }
    this.select(this.selectedIndex);
  }

  private createStartButton(): void {
    const button = this.add
      .rectangle(
        MENU_START_BUTTON.x,
        MENU_START_BUTTON.y,
        MENU_START_BUTTON.width,
        MENU_START_BUTTON.height,
        UI_COLORS.buttonFill,
      )
      .setStrokeStyle(2, 0xffffff)
      .setInteractive({ useHandCursor: true });
    button.on('pointerover', () => button.setFillStyle(UI_COLORS.buttonFillHover));
    button.on('pointerout', () => button.setFillStyle(UI_COLORS.buttonFill));
    button.on('pointerdown', this.start);
    this.add
      .text(MENU_START_BUTTON.x, MENU_START_BUTTON.y, 'Start', {
        fontFamily: 'monospace',
        fontSize: '28px',
        color: '#ffffff',
      })
      .setOrigin(0.5);
  }

  private addHint(x: number, y: number, content: string): void {
    this.add
      .text(x, y, content, { fontFamily: 'monospace', fontSize: '16px', color: UI_COLORS.hintText })
      .setOrigin(0.5);
  }

  /** Highlights card `index` (an unlocked one). */
  private select(index: number): void {
    this.selectedIndex = index;
    for (let card = 0; card < this.cards.length; card++) {
      this.cards[card]!.setSelected(card === index);
    }
  }

  private readonly onStartKey = (event: KeyboardEvent): void => {
    if (event.repeat) return;
    this.start();
  };

  private readonly onLeft = (): void => {
    this.select(nextUnlockedIndex(CHARACTER_PICKS, this.selectedIndex, -1));
  };

  private readonly onRight = (): void => {
    this.select(nextUnlockedIndex(CHARACTER_PICKS, this.selectedIndex, 1));
  };

  /** Guarded: while the test loop sleeps Phaser replays queued key events, so one key can fire twice. */
  private readonly start = (): void => {
    if (this.starting) return;
    const pick = CHARACTER_PICKS[this.selectedIndex];
    if (pick === undefined || pick.character === null) {
      throw new Error(`Cannot start: card ${this.selectedIndex} is missing or locked`);
    }
    this.starting = true;
    chooseCharacter(pick.character);
    getAudio().playSfx('select', 0);
    this.scene.start(SCENE_KEYS.game);
  };
}
