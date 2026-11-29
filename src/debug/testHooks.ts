import Phaser from 'phaser';
import { FRAME_MS } from '../logic/runClock';
import { getMoveOverride, setMoveOverride } from '../systems/moveInput';
import type { GameScene } from '../scenes/GameScene';
import type { DebugOverlayScene } from './DebugOverlayScene';

export interface TestState {
  scene: string;
  ready: boolean;
  seed: number;
  frames: number;
  elapsedMs: number;
  move: { x: number; y: number };
  overlayVisible: boolean;
  player: { x: number; y: number; hp: number; maxHp: number; speed: number } | null;
  camera: { centerX: number; centerY: number } | null;
}

export interface TestApi {
  ready: boolean;
  step(ms: number): void;
  setMove(x: number, y: number): void;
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
    state(): TestState {
      const scene = game.scene.getScene('Game') as GameScene;
      const clock = scene.clock as GameScene['clock'] | undefined;
      const m = getMoveOverride();
      const overlay =
        game.scene.isActive('DebugOverlay') &&
        (game.scene.getScene('DebugOverlay') as DebugOverlayScene).overlayVisible;
      const p = api.ready ? (scene.player as GameScene['player'] | undefined) : undefined;
      const mid = p ? scene.cameras.main.midPoint : undefined;
      return {
        scene: 'Game',
        ready: api.ready && clock !== undefined,
        seed: opts.seed,
        frames: clock ? clock.frames : 0,
        elapsedMs: clock ? clock.elapsedMs : 0,
        move: { x: m.x, y: m.y },
        overlayVisible: overlay,
        player: p
          ? { x: p.x, y: p.y, hp: p.health.hp, maxHp: p.health.maxHp, speed: p.speed }
          : null,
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
