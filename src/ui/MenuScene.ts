import Phaser from 'phaser';
import { MENU_START_BUTTON, UI_COLORS } from '../data/ui';
import { getAudio } from '../audio/AudioDirector';
import { SCENE_KEYS } from '../shared/sceneKeys';

/**
 * Start menu: title, Start button and a hint. Start (button click, Enter or Space) begins the run.
 * Each of those is a user gesture, which also unlocks Phaser's WebAudio on its own.
 */
export class MenuScene extends Phaser.Scene {
  private starting = false;

  constructor() {
    super(SCENE_KEYS.menu);
  }

  create(): void {
    this.starting = false;
    getAudio()?.playMusic('menu');
    const centerX = this.scale.width / 2;
    this.add
      .text(centerX, 190, 'Project Survivors', {
        fontFamily: 'monospace',
        fontSize: '48px',
        color: '#ffffff',
      })
      .setOrigin(0.5);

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
    this.add
      .text(centerX, 380, 'WASD / arrows to move · Esc to pause · M: mute', {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: UI_COLORS.hintText,
      })
      .setOrigin(0.5);

    const keyboard = this.input.keyboard!;
    keyboard.on('keydown-ENTER', this.onKey);
    keyboard.on('keydown-SPACE', this.onKey);
  }

  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.repeat) return;
    this.start();
  };

  /** Guarded: while the test loop sleeps Phaser replays queued key events, so one key can fire twice. */
  private readonly start = (): void => {
    if (this.starting) return;
    this.starting = true;
    getAudio()?.playSfx('select', 0);
    this.scene.start(SCENE_KEYS.game);
  };
}
