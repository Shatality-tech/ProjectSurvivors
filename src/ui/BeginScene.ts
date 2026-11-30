import Phaser from 'phaser';
import { UI_COLORS } from '../data/ui';
import { startsBegin } from './rules/beginInput';
import { SCENE_KEYS } from '../shared/sceneKeys';

/**
 * Production-only "Click to begin" screen. Browsers keep audio locked until a user gesture, so the
 * first click or key press (which also unlocks Phaser's WebAudio) opens the menu, where the town
 * track fades in. M only mutes (handled by the SoundButton scene) and does not count as a gesture
 * to begin; a click on the sound button never reaches this scene, since that scene is on top.
 */
export class BeginScene extends Phaser.Scene {
  private begun = false;

  constructor() {
    super(SCENE_KEYS.begin);
  }

  create(): void {
    this.begun = false;
    this.add
      .text(this.scale.width / 2, this.scale.height / 2, 'Click to begin', {
        fontFamily: 'monospace',
        fontSize: '32px',
        color: UI_COLORS.hintText,
      })
      .setOrigin(0.5);
    this.input.on('pointerdown', this.begin);
    this.input.keyboard!.on('keydown', this.onKey);
  }

  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.repeat || !startsBegin(event.keyCode)) return;
    this.begin();
  };

  /** Guarded: while the test loop sleeps Phaser replays queued input, so one gesture can fire twice. */
  private readonly begin = (): void => {
    if (this.begun) return;
    this.begun = true;
    this.scene.start(SCENE_KEYS.menu);
  };
}
