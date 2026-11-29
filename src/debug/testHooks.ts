import Phaser from 'phaser';
import { FRAME_MS } from '../logic/runClock';
import { isEnemyId } from '../data/enemies';
import type { RunSummary } from '../logic/runSummary';
import { setInvincible } from '../systems/invincibility';
import { setSpawningEnabled } from '../systems/spawnControl';
import { setWeaponsEnabled } from '../systems/weaponControl';
import { getMoveOverride, setMoveOverride } from '../systems/moveInput';
import { runBench, type BenchOptions, type BenchResult } from './bench';
import { getPools } from './debugStats';
import type { GameScene } from '../scenes/GameScene';
import type { DebugOverlayScene } from './DebugOverlayScene';

export interface TestState {
  scene: 'Game' | 'GameOver';
  ready: boolean;
  seed: number;
  frames: number;
  elapsedMs: number;
  move: { x: number; y: number };
  overlayVisible: boolean;
  player: {
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    speed: number;
    /** Inside the hit window (not the setInvincible flag). */
    invulnerable: boolean;
  } | null;
  enemies: { active: number; total: number; recycled: number; maxDistance: number } | null;
  projectiles: { active: number; total: number } | null;
  pools: { name: string; active: number; total: number }[];
  kills: number;
  level: number;
  /** Run summary once the run has ended, else null. */
  gameOver: RunSummary | null;
  camera: { centerX: number; centerY: number } | null;
}

export interface TestApi {
  ready: boolean;
  step(ms: number): void;
  setMove(x: number, y: number): void;
  setInvincible(on: boolean): void;
  /** Turns the enemy Spawner on or off (default on; survives restarts). */
  setSpawning(on: boolean): void;
  /** Turns weapon auto-fire on or off (default on; survives restarts). */
  setWeapons(on: boolean): void;
  /**
   * Spawns `count` enemies of `type` at `at`, or on the ring (seeded angles) without `at`.
   * Returns how many spawned (the pool may be full). TypeError on an unknown type, RangeError unless
   * count is a non-negative integer, TypeError unless `at.x` and `at.y` are finite numbers, Error before ready or once the run has ended.
   */
  spawn(type: string, count: number, at?: { x: number; y: number }): number;
  /** Runs the benchmark with synthetic stepping (same clock as step()). Error before ready or once the run has ended. */
  bench(options?: BenchOptions): BenchResult;
  state(): TestState;
}

declare global {
  interface Window {
    __test?: TestApi;
  }
}

const MAX_STEP_MS = 600000;

export function installTestHooks(
  game: Phaser.Game,
  opts: { seed: number; sleepOnReady: boolean },
): void {
  let t = 0;
  const api: TestApi = {
    ready: false,
    step(ms: number): void {
      if (!api.ready) throw new Error('__test.step called before ready');
      if (ms < 0) throw new RangeError(`Invalid step ms: ${ms}`);
      if (!Number.isFinite(ms) || ms > MAX_STEP_MS) throw new RangeError(`Step too large: ${ms}`);
      if (game.loop.running) {
        game.loop.sleep();
        t = game.loop.time;
      }
      const n = Math.round(ms / FRAME_MS);
      for (let i = 0; i < n; i++) {
        t += FRAME_MS;
        if (i < n - 1) game.headlessStep(t, FRAME_MS);
        else game.step(t, FRAME_MS);
      }
    },
    setMove(x: number, y: number): void {
      setMoveOverride(x, y);
    },
    setInvincible(on: boolean): void {
      setInvincible(on);
    },
    setSpawning(on: boolean): void {
      setSpawningEnabled(on);
    },
    setWeapons(on: boolean): void {
      setWeaponsEnabled(on);
    },
    spawn(type: string, count: number, at?: { x: number; y: number }): number {
      if (!api.ready) throw new Error('__test.spawn called before ready');
      if (!isEnemyId(type)) throw new TypeError(`Unknown enemy type: ${type}`);
      if (!Number.isInteger(count) || count < 0) throw new RangeError(`Invalid count: ${count}`);
      if (at !== undefined && !(Number.isFinite(at.x) && Number.isFinite(at.y))) {
        throw new TypeError(`Invalid spawn position: ${String(at.x)}, ${String(at.y)}`);
      }
      const scene = game.scene.getScene('Game') as GameScene;
      // Check runSummary, not isActive('GameOver'): the overlay launch is queued until the next step.
      if (scene.runSummary !== null) throw new Error('__test.spawn called after the run ended');
      let spawned = 0;
      for (let i = 0; i < count; i++) {
        const enemy = at
          ? scene.enemies.spawnAt(type, at.x, at.y)
          : scene.enemies.spawnOnRing(type);
        if (enemy === null) break;
        spawned++;
      }
      return spawned;
    },
    bench(options: BenchOptions = {}): BenchResult {
      if (!api.ready) throw new Error('__test.bench called before ready');
      if (game.loop.running) {
        game.loop.sleep();
        t = game.loop.time;
      }
      const scene = game.scene.getScene('Game') as GameScene;
      return runBench(
        scene,
        () => {
          t += FRAME_MS;
          game.step(t, FRAME_MS);
        },
        options,
      );
    },
    state(): TestState {
      const scene = game.scene.getScene('Game') as GameScene;
      const clock = scene.clock as GameScene['clock'] | undefined;
      const m = getMoveOverride();
      const overlay =
        game.scene.isActive('DebugOverlay') &&
        (game.scene.getScene('DebugOverlay') as DebugOverlayScene).overlayVisible;
      const p = api.ready ? (scene.player as GameScene['player'] | undefined) : undefined;
      const enemies = api.ready ? (scene.enemies as GameScene['enemies'] | undefined) : undefined;
      const weapons = api.ready ? (scene.weapons as GameScene['weapons'] | undefined) : undefined;
      const mid = p ? scene.cameras.main.midPoint : undefined;
      return {
        scene: game.scene.isActive('GameOver') ? 'GameOver' : 'Game',
        ready: api.ready && clock !== undefined,
        seed: opts.seed,
        frames: clock ? clock.frames : 0,
        elapsedMs: clock ? clock.elapsedMs : 0,
        move: { x: m.x, y: m.y },
        overlayVisible: overlay,
        player: p
          ? {
              x: p.x,
              y: p.y,
              hp: p.health.hp,
              maxHp: p.health.maxHp,
              speed: p.speed,
              invulnerable: p.isInvulnerable(clock ? clock.elapsedMs : 0),
            }
          : null,
        enemies: enemies
          ? {
              active: enemies.activeCount(),
              total: enemies.totalCount(),
              recycled: enemies.recycledCount,
              maxDistance: enemies.maxDistanceFromPlayer(),
            }
          : null,
        projectiles: weapons
          ? { active: weapons.activeCount(), total: weapons.totalCount() }
          : null,
        pools: getPools().map((pool) => ({
          name: pool.name,
          active: pool.active(),
          total: pool.total(),
        })),
        kills: api.ready ? scene.kills : 0,
        level: api.ready ? scene.level : 1,
        gameOver: api.ready ? scene.runSummary : null,
        camera: mid ? { centerX: mid.x, centerY: mid.y } : null,
      };
    },
  };
  window.__test = api;
  if (opts.sleepOnReady) {
    const drive = (): void => {
      if (api.ready) return;
      t += FRAME_MS;
      game.step(t, FRAME_MS);
      setTimeout(drive, 0);
    };
    game.events.once(Phaser.Core.Events.PRE_STEP, () => {
      game.loop.sleep();
      t = game.loop.time;
      setTimeout(drive, 0);
    });
  }
  game.scene.getScene('Game').events.on(Phaser.Scenes.Events.CREATE, () => {
    if (opts.sleepOnReady && game.loop.running) game.loop.sleep();
    api.ready = true;
  });
}
