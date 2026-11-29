import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';
import { DebugOverlayScene } from './debug/DebugOverlayScene';
import { installTestHooks } from './debug/testHooks';
import { parseLaunchParams } from './util/launchParams';
import { setGameSeed } from './util/rng';

const params = parseLaunchParams(window.location.search);
setGameSeed(params.seed);
const hooks = import.meta.env.DEV || params.test;

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 960,
    height: 540,
  },
  backgroundColor: '#1a1a24',
  physics: {
    default: 'arcade',
    arcade: { fixedStep: true, fps: 60 },
  },
  scene: [BootScene, GameScene, DebugOverlayScene],
  callbacks: {
    postBoot: (g) => {
      if (!hooks) return;
      installTestHooks(g, { seed: params.seed, sleepOnReady: params.test });
      g.scene.start('DebugOverlay');
    },
  },
};

new Phaser.Game(config);
