import type { Separation } from '../data/world';
import type { Vec2 } from '../logic/movement';
import type { GameScene } from '../scenes/GameScene';
import { getRunOptions } from '../systems/runOptions';
import { isInvincible, setInvincible } from '../systems/invincibility';
import { percentile } from '../util/stats';

/** Frame counts for a benchmark run. */
export interface BenchOptions {
  /** Timed frames (positive integer, default 600). */
  frames?: number;
  /** Untimed warm-up frames (integer >= 0, default 60). */
  warmup?: number;
}

/** Step-time percentiles of one benchmark run, in milliseconds. */
export interface BenchResult {
  frames: number;
  enemies: number;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
  separation: Separation;
}

const DEFAULT_FRAMES = 600;
const DEFAULT_WARMUP = 60;
const ENEMIES_PER_RING = 30;
const FIRST_RING_RADIUS = 150;
const RING_SPACING = 60;

/**
 * Offset of formation slot `index` from the formation centre: ring = floor(index / 30),
 * radius 150 + 60 * ring, angle 2 pi * (index mod 30) / 30. No RNG, so every bench run starts
 * identically. `runBench` adds the player position to centre the formation on the player.
 */
export function benchFormationPoint(index: number, out: Vec2): Vec2 {
  const ring = Math.floor(index / ENEMIES_PER_RING);
  const radius = FIRST_RING_RADIUS + RING_SPACING * ring;
  const angle = (2 * Math.PI * (index % ENEMIES_PER_RING)) / ENEMIES_PER_RING;
  out.x = radius * Math.cos(angle);
  out.y = radius * Math.sin(angle);
  return out;
}

function checkCount(name: string, value: number, minimum: number): void {
  if (!Number.isInteger(value) || value < minimum) {
    throw new RangeError(`Invalid bench ${name}: ${value}`);
  }
}

/**
 * Fills the enemy pool with walkers in a formation centred on the player's current position
 * (so nothing is recycled), turns invincibility on, runs `warmup`
 * untimed frames then `frames` timed frames through `stepFrame` (each a rendering game step) and
 * returns step-time percentiles. The debug overlay sleeps meanwhile: its text update would sit
 * right in p95. `enemies` is the active count after timing. Timing is CPU side (async GPU work
 * is not counted). Throws Error if the run has ended. Invincibility and the overlay are restored
 * even if a step throws.
 */
export function runBench(
  scene: GameScene,
  stepFrame: () => void,
  options: BenchOptions,
): BenchResult {
  const frames = options.frames ?? DEFAULT_FRAMES;
  const warmup = options.warmup ?? DEFAULT_WARMUP;
  checkCount('frames', frames, 1);
  checkCount('warmup', warmup, 0);

  if (scene.runSummary !== null) throw new Error('__test.bench called after the run ended');

  const manager = scene.game.scene;
  const overlayWasActive = manager.isActive('DebugOverlay');
  if (overlayWasActive) manager.sleep('DebugOverlay');
  const wasInvincible = isInvincible();
  setInvincible(true);

  const centreX = scene.player.x;
  const centreY = scene.player.y;
  const point: Vec2 = { x: 0, y: 0 };
  const poolSize = scene.enemies.totalCount();
  for (let slot = 0; slot < poolSize; slot++) {
    benchFormationPoint(slot, point);
    point.x += centreX;
    point.y += centreY;
    if (scene.enemies.spawnAt('walker', point.x, point.y) === null) break;
  }

  const timings: number[] = new Array<number>(frames);
  try {
    for (let i = 0; i < warmup; i++) stepFrame();
    for (let i = 0; i < frames; i++) {
      const startMs = performance.now();
      stepFrame();
      timings[i] = performance.now() - startMs;
    }
  } finally {
    setInvincible(wasInvincible);
    if (overlayWasActive) manager.wake('DebugOverlay');
  }
  timings.sort((a, b) => a - b);

  return {
    frames,
    enemies: scene.enemies.activeCount(),
    p50Ms: percentile(timings, 50),
    p95Ms: percentile(timings, 95),
    maxMs: percentile(timings, 100),
    separation: getRunOptions().separation,
  };
}
