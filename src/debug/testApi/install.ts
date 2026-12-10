import Phaser from 'phaser';
import { FRAME_MS } from '../../run/rules/runClock';
import type { GameScene } from '../../run/GameScene';
import {
  setInvincible,
  setMoveOverride,
  setPickupEnabled,
  setSpawningEnabled,
} from '../../run/runOverrides';
import { SCENE_KEYS } from '../../shared/sceneKeys';
import { runBench, type BenchOptions, type BenchResult } from '../bench';
import * as commands from './commands';
import { applyPlayerStatus } from './playerStatusCommands';
import { buildState } from './state/buildState';
import { SyntheticStepper } from './stepping';
import type { SpawnOptions, StatusOptions, StatusHookTarget, TestApi, TestState } from './types';

/** The longest single `step()`, so a typo can't freeze the page for minutes. */
const MAX_STEP_MS = 600000;

/** How the page was opened: the seed for `state()`, and whether tests drive time. */
export interface TestHookOptions {
  seed: number;
  /** `?test=1`: once Game is ready the browser loop sleeps and time moves only through `step()`. */
  sleepOnReady: boolean;
}

/**
 * Installs `window.__test` (dev builds and `?test=1` only). Rules for deterministic stepping:
 * docs/dev-plan.md section 3.1.
 */
export function installTestHooks(game: Phaser.Game, options: TestHookOptions): void {
  const stepper = new SyntheticStepper(game);
  const gameScene = (): GameScene => game.scene.getScene(SCENE_KEYS.game) as GameScene;
  const requireReady = (command: string): void => {
    if (!api.ready) throw new Error(`__test.${command} called before ready`);
  };

  const api: TestApi = {
    ready: false,
    step(ms: number): void {
      requireReady('step');
      if (ms < 0) throw new RangeError(`Invalid step ms: ${ms}`);
      if (!Number.isFinite(ms) || ms > MAX_STEP_MS) throw new RangeError(`Step too large: ${ms}`);
      stepper.takeOverLoop();
      stepper.runFrames(Math.round(ms / FRAME_MS));
    },
    setMove: (x, y) => setMoveOverride(x, y),
    renderedFrames: () => stepper.renderedFrames,
    setInvincible: (on) => setInvincible(on),
    setSpawning: (on) => setSpawningEnabled(on),
    setSkills: (on, id) => commands.setSkills(on, id),
    setUpgradePool: (ids) => commands.setUpgradePoolChecked(ids),
    setBossSkills: (ids) => commands.setBossSkillsChecked(ids),
    setPickup: (on) => setPickupEnabled(on),
    setStage(index: number): void {
      requireReady('setStage');
      commands.setStage(gameScene(), index);
    },
    startWaveEvent(index: number): void {
      requireReady('startWaveEvent');
      commands.startWaveEvent(gameScene(), index);
    },
    grantXp(amount: number): void {
      requireReady('grantXp');
      commands.grantXp(gameScene(), amount);
    },
    pickUpgrade(index: number): void {
      requireReady('pickUpgrade');
      commands.pickUpgrade(gameScene(), index);
    },
    rerollUpgrades(): boolean {
      requireReady('rerollUpgrades');
      return commands.rerollUpgrades(gameScene());
    },
    banishUpgrade(index: number): boolean {
      requireReady('banishUpgrade');
      return commands.banishUpgrade(gameScene(), index);
    },
    spendStat(id: string): boolean {
      requireReady('spendStat');
      return commands.spendStat(gameScene(), id);
    },
    setStats(values): void {
      requireReady('setStats');
      commands.setStats(gameScene(), values);
    },
    dropGem(x: number, y: number, xp: number): void {
      requireReady('dropGem');
      commands.dropGem(gameScene(), x, y, xp);
    },
    dropPickup(kind: string, x: number, y: number): void {
      requireReady('dropPickup');
      commands.dropPickup(gameScene(), kind, x, y);
    },
    spawn(
      type: string,
      count: number,
      at?: { x: number; y: number },
      spawnOptions?: SpawnOptions,
    ): number {
      requireReady('spawn');
      return commands.spawn(gameScene(), type, count, at, spawnOptions);
    },
    applyStatus(target: StatusHookTarget, status: string, statusOptions?: StatusOptions): number {
      requireReady('applyStatus');
      return commands.applyStatus(gameScene(), target, status, statusOptions);
    },
    applyPlayerStatus(id: string, durationMs?: number, strength?: number): 'applied' | 'immune' {
      requireReady('applyPlayerStatus');
      return applyPlayerStatus(gameScene(), id, durationMs, strength);
    },
    bench(benchOptions: BenchOptions = {}): BenchResult {
      requireReady('bench');
      stepper.takeOverLoop();
      return runBench(gameScene(), () => stepper.runRenderedFrame(), benchOptions);
    },
    state: (): TestState => buildState(game, api.ready, options.seed),
  };
  window.__test = api;

  if (options.sleepOnReady) driveSyntheticFramesUntilReady(game, stepper, () => api.ready);
  game.scene.getScene(SCENE_KEYS.game).events.on(Phaser.Scenes.Events.CREATE, () => {
    if (options.sleepOnReady && game.loop.running) game.loop.sleep();
    api.ready = true;
  });
}

/**
 * Before the first run exists (menu, Begin screen) tests can't call `step()`, so synthetic frames
 * are run on a timer in real time from the first game step until Game is ready. Same clock as
 * `step()`, so the frame count stays exact.
 */
function driveSyntheticFramesUntilReady(
  game: Phaser.Game,
  stepper: SyntheticStepper,
  isReady: () => boolean,
): void {
  const driveOneFrame = (): void => {
    if (isReady()) return;
    stepper.runRenderedFrame();
    setTimeout(driveOneFrame, 0);
  };
  game.events.once(Phaser.Core.Events.PRE_STEP, () => {
    stepper.sleepLoop();
    setTimeout(driveOneFrame, 0);
  });
}
