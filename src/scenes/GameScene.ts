import Phaser from 'phaser';
import { createRunClock, type RunClock } from '../logic/runClock';

export class GameScene extends Phaser.Scene {
  clock!: RunClock;
  private skipNextUpdate = true;

  constructor() {
    super('Game');
  }

  create(): void {
    this.clock = createRunClock();
    this.skipNextUpdate = true;
    const { width, height } = this.scale;
    this.add
      .text(width / 2, height / 2, 'Project Survivors', { fontSize: '32px', color: '#ffffff' })
      .setOrigin(0.5);
  }

  override update(_t: number, delta: number): void {
    if (this.skipNextUpdate) {
      this.skipNextUpdate = false;
      return;
    }
    this.clock.advance(delta);
  }
}
