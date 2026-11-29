import Phaser from 'phaser';
import { PLAYER } from '../data/player';
import { createHealth, type Health } from '../logic/health';

export class Player extends Phaser.Physics.Arcade.Sprite {
  readonly health: Health;
  readonly speed: number;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'player');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    (this.body as Phaser.Physics.Arcade.Body).setCircle(PLAYER.radius);
    this.health = createHealth(PLAYER.maxHp);
    this.speed = PLAYER.speed;
  }
}
