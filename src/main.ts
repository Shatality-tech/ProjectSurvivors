import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  width: 960,
  height: 540,
  backgroundColor: '#1a1a24',
  physics: {
    default: 'arcade',
    arcade: { fixedStep: true, fps: 60 },
  },
  scene: [BootScene],
};

new Phaser.Game(config);
