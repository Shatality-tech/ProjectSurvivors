import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { MenuScene } from './scenes/MenuScene';
import { GameScene } from './scenes/GameScene';
import { GameOverScene } from './scenes/GameOverScene';
import { LevelUpScene } from './scenes/LevelUpScene';
import { PauseScene } from './scenes/PauseScene';
import { BeginScene } from './scenes/BeginScene';
import { SoundButtonScene } from './scenes/SoundButtonScene';
import { ENEMY_SEPARATION, WORLD } from './data/world';
import {
  setProjectilePoolSize,
  setRunOptions,
  setStartWithClickToBegin,
  setStartWithMenu,
} from './systems/runOptions';
import { DebugOverlayScene } from './debug/DebugOverlayScene';
import { installTestHooks } from './debug/testHooks';
import { parseLaunchParams, wantsClickToBegin, wantsMenu } from './util/launchParams';
import { setGameSeed } from './util/rng';

const params = parseLaunchParams(window.location.search);
// Production runs should differ from each other, but tests need the default seed 1, so a random
// seed is picked only without a valid seed param and without test=1. Boot code, not game code.
const seed =
  params.seedProvided || params.test ? params.seed : crypto.getRandomValues(new Uint32Array(1))[0]!;
setGameSeed(seed);
setStartWithMenu(wantsMenu(window.location.search));
setStartWithClickToBegin(wantsClickToBegin(window.location.search));
if (params.test && params.bench) {
  setRunOptions({
    enemyPoolSize: WORLD.benchEnemyPoolSize,
    separation: params.separation ?? ENEMY_SEPARATION,
  });
  setProjectilePoolSize(WORLD.benchProjectilePoolSize);
}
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
  // Overlays before the debug overlay so their backdrops do not cover it. The sound button is last:
  // it renders above and gets input before every other scene.
  scene: [
    BootScene,
    MenuScene,
    GameScene,
    LevelUpScene,
    PauseScene,
    GameOverScene,
    DebugOverlayScene,
    BeginScene,
    SoundButtonScene,
  ],
  callbacks: {
    postBoot: (g) => {
      if (!hooks) return;
      installTestHooks(g, { seed, sleepOnReady: params.test });
      g.scene.start('DebugOverlay');
    },
  },
};

new Phaser.Game(config);
