import Phaser from 'phaser';
import type { GameScene } from '../run/GameScene';
import { getPools } from '../shared/poolRegistry';
import { SCENE_KEYS } from '../shared/sceneKeys';

export class DebugOverlayScene extends Phaser.Scene {
  private text!: Phaser.GameObjects.Text;
  private counter = 0;

  constructor() {
    super(SCENE_KEYS.debugOverlay);
  }

  get overlayVisible(): boolean {
    return this.text.visible;
  }

  create(): void {
    this.counter = 0;
    this.text = this.add
      .text(4, 4, '', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#ffffff',
        backgroundColor: 'rgba(0,0,0,0.6)',
      })
      .setDepth(10000);
    const key = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.BACKTICK);
    key.on('down', () => {
      this.text.setVisible(!this.text.visible);
    });
    this.refresh();
  }

  override update(): void {
    this.counter++;
    if (this.counter % 15 === 0) this.refresh();
  }

  private refresh(): void {
    const game = this.scene.get(SCENE_KEYS.game) as GameScene;
    const clock = game.clock;
    const frames = clock ? clock.frames : 0;
    const elapsed = clock ? clock.elapsedMs : 0;
    const pools = getPools();
    let poolLine = 'pools none';
    if (pools.length > 0) {
      poolLine = 'pools';
      for (const pool of pools) poolLine += ` ${pool.name} ${pool.active()}/${pool.total()}`;
    }
    this.text.setText(
      `FPS ${this.game.loop.actualFps.toFixed(0)}  frames ${frames}  t ${(elapsed / 1000).toFixed(2)}s\n` +
        `entities ${game.children.length}\n${poolLine}`,
    );
  }
}
