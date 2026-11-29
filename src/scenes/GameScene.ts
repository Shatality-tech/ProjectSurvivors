import Phaser from 'phaser';
import { Player } from '../entities/Player';
import { createRunClock, type RunClock } from '../logic/runClock';
import { PlayerController } from '../systems/PlayerController';

export class GameScene extends Phaser.Scene {
  clock!: RunClock;
  player!: Player;
  private controller!: PlayerController;
  private bg!: Phaser.GameObjects.TileSprite;
  private skipNextUpdate = true;

  constructor() {
    super('Game');
  }

  create(): void {
    this.clock = createRunClock();
    this.skipNextUpdate = true;
    this.bg = this.add
      .tileSprite(0, 0, this.scale.width, this.scale.height, 'ground')
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(-10);
    this.player = new Player(this, 0, 0);
    this.controller = new PlayerController(this, this.player);
    this.controller.update();
    const cam = this.cameras.main;
    cam.startFollow(this.player, false, 1, 1);
    cam.on(Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, this.syncBackground);
    this.events.on(Phaser.Scenes.Events.PRE_UPDATE, this.controller.update);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      cam.off(Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, this.syncBackground);
      this.events.off(Phaser.Scenes.Events.PRE_UPDATE, this.controller.update);
    });
  }

  private readonly syncBackground = (cam: Phaser.Cameras.Scene2D.Camera): void => {
    // Whole pixels: fractional offsets blur the 1px grid lines under Scale.FIT.
    this.bg.tilePositionX = Math.round(cam.scrollX);
    this.bg.tilePositionY = Math.round(cam.scrollY);
  };

  override update(_t: number, delta: number): void {
    if (this.skipNextUpdate) {
      this.skipNextUpdate = false;
      return;
    }
    this.clock.advance(delta);
  }
}
