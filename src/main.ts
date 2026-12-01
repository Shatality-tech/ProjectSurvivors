import Phaser from 'phaser';
import { BootScene } from './app/BootScene';
import { MenuScene } from './ui/MenuScene';
import { GameScene } from './run/GameScene';
import { GameOverScene } from './ui/GameOverScene';
import { LevelUpScene } from './ui/LevelUpScene';
import { PauseScene } from './ui/PauseScene';
import { BeginScene } from './ui/BeginScene';
import { SoundButtonScene } from './ui/SoundButtonScene';
import { ENEMY_SEPARATION, WORLD } from './data/world';
import { DebugOverlayScene } from './debug/DebugOverlayScene';
import { installTestHooks } from './debug/testApi/install';
import {
  characterFromUrl,
  parseLaunchParams,
  startLevelFromUrl,
  wantsClickToBegin,
  wantsMenu,
} from './app/launchParams';
import { chooseCharacter } from './shared/characterChoice';
import { setLaunchOptions } from './shared/launchOptions';
import { setStartLevel } from './shared/startLevel';
import { setGameSeed } from './shared/rng';
import { SCENE_KEYS } from './shared/sceneKeys';

const params = parseLaunchParams(window.location.search);
// Production runs should differ from each other, but tests need the default seed 1, so a random
// seed is picked only without a valid seed param and without test=1. Boot code, not game code.
const seed =
  params.seedProvided || params.test ? params.seed : crypto.getRandomValues(new Uint32Array(1))[0]!;
setGameSeed(seed);
const pickedCharacter = characterFromUrl(window.location.search);
// The bench fires Fire Bolt via fireAt, which a Knight does not own, so class= is ignored there.
if (pickedCharacter !== null && !(params.test && params.bench)) chooseCharacter(pickedCharacter);
setLaunchOptions({
  startWithMenu: wantsMenu(window.location.search),
  startWithClickToBegin: wantsClickToBegin(window.location.search),
});
setStartLevel(startLevelFromUrl(window.location.search, import.meta.env.DEV));
if (params.test && params.bench) {
  setLaunchOptions({
    enemyPoolSize: WORLD.benchEnemyPoolSize,
    projectilePoolSize: WORLD.benchProjectilePoolSize,
    separation: params.separation ?? ENEMY_SEPARATION,
  });
}
const withTestHooks = import.meta.env.DEV || params.test;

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
    postBoot: (game) => {
      if (!withTestHooks) return;
      installTestHooks(game, { seed, sleepOnReady: params.test });
      game.scene.start(SCENE_KEYS.debugOverlay);
    },
  },
};

new Phaser.Game(config);
