import Phaser from 'phaser';
import type { GameScene } from '../run/GameScene';
import { SCENE_KEYS } from '../shared/sceneKeys';

/** Overlay shown while the run is paused by Esc or by the tab/window losing focus. */
export class PauseScene extends Phaser.Scene {
  private hasUpdated = false;

  constructor() {
    super(SCENE_KEYS.pause);
  }

  create(): void {
    this.hasUpdated = false;
    const centerX = this.scale.width / 2;
    const centerY = this.scale.height / 2;
    this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, 0x000000, 0.6)
      .setOrigin(0)
      .setScrollFactor(0);
    this.add
      .text(centerX, centerY - 20, 'Paused', {
        fontFamily: 'monospace',
        fontSize: '48px',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    this.add
      .text(centerX, centerY + 40, 'Press Esc to resume', {
        fontFamily: 'monospace',
        fontSize: '20px',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    this.input.keyboard!.on('keydown-ESC', this.resume);
  }

  override update(): void {
    this.hasUpdated = true;
  }

  /**
   * Both guards are load-bearing. The Esc that opened this overlay is still in the keyboard queue
   * and gets replayed, so it is ignored until the first update has run. While the test loop sleeps
   * Phaser also replays older key events, so anything arriving when the pause reason is not
   * 'menu' is ignored quietly.
   */
  private readonly resume = (event: KeyboardEvent): void => {
    // Auto-repeat from holding Esc must not toggle the overlay.
    if (event.repeat || !this.hasUpdated) return;
    const game = this.scene.get(SCENE_KEYS.game) as GameScene;
    if (game.pauseState.reason !== 'menu') return;
    game.resumeRun('menu');
  };
}
