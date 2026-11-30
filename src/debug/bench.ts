import type Phaser from 'phaser';
import type { Separation } from '../data/world';
import type { Vec2 } from '../shared/vec2';
import type { GameScene } from '../run/GameScene';
import { getLaunchOptions } from '../shared/launchOptions';
import {
  areSkillsEnabled,
  isInvincible,
  isPickupEnabled,
  isSkillFlagOn,
  setInvincible,
  setPickupEnabled,
  setSkillEnabled,
  setSkillsEnabled,
} from '../run/runOverrides';
import { percentile } from './stats';
import { SCENE_KEYS } from '../shared/sceneKeys';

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
  /** Minimum projectiles in flight, read after each timed step. */
  projectiles: number;
  /** Minimum gems on the ground, read after each timed step. */
  gems: number;
  /** Minimum visible Orbit blades, read after each timed step (3 at Sight L5). */
  orbitBlades: number;
  /** Minimum active damage numbers, read after each timed step. */
  damageNumbers: number;
  /** Novas fired during warm-up and timed frames. */
  novas: number;
  /** Orbit blade hits during warm-up and timed frames. */
  orbitHits: number;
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
/** Bench enemies cannot be killed, so all 300 stay alive for the whole run. */
const BENCH_ENEMY_HP = 1e9;
/** Bench bolts pierce everything and fly their full range. */
const BENCH_PROJECTILE_HITS = 1e9;
/** Walkers placed on the inner ring, inside the reach of Magnum Break L5 (120 px) and Sight L5 (112 px). */
const INNER_RING_ENEMIES = 12;
const INNER_RING_RADIUS = 100;
/** Projectile start offsets are spread over this many frames of travel so expiries do not coincide. */
const STAGGER_STEPS = 60;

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

/**
 * Tops the projectile pool up with bolts fired from the player at formation slots. Each new bolt
 * pierces everything and starts (slot % 60) / 60 of its range along its path (startX/startY stay
 * at the player), so the bolts expire spread over about 60 frames. Untimed: called between frames.
 * Returns the updated running slot counter.
 */
function topUpProjectiles(scene: GameScene, point: Vec2, nextSlot: number): number {
  const skills = scene.skills;
  const playerX = scene.player.x;
  const playerY = scene.player.y;
  const poolSize = skills.projectiles.totalCount();
  let slot = nextSlot;
  while (skills.projectiles.activeCount() < poolSize) {
    benchFormationPoint(slot % poolSize, point);
    const bolt = skills.fireAt('fireBolt', playerX, playerY, playerX + point.x, playerY + point.y);
    if (bolt === null) break;
    bolt.hitsLeft = BENCH_PROJECTILE_HITS;
    const body = bolt.body as Phaser.Physics.Arcade.Body;
    const velocityX = body.velocity.x;
    const velocityY = body.velocity.y;
    const speed = Math.hypot(velocityX, velocityY);
    const travelled = ((slot % STAGGER_STEPS) / STAGGER_STEPS) * bolt.range;
    // body.reset zeroes the velocity, so it is set again afterwards.
    body.reset(
      playerX + (velocityX / speed) * travelled,
      playerY + (velocityY / speed) * travelled,
    );
    bolt.setVelocity(velocityX, velocityY);
    slot++;
  }
  return slot;
}

/** Offset of inner-ring slot `index` (of INNER_RING_ENEMIES) from the formation centre. No RNG. */
function innerRingPoint(index: number, out: Vec2): Vec2 {
  const angle = (2 * Math.PI * index) / INNER_RING_ENEMIES;
  out.x = INNER_RING_RADIUS * Math.cos(angle);
  out.y = INNER_RING_RADIUS * Math.sin(angle);
  return out;
}

function checkCount(name: string, value: number, minimum: number): void {
  if (!Number.isInteger(value) || value < minimum) {
    throw new RangeError(`Invalid bench ${name}: ${value}`);
  }
}

/**
 * Fills the enemy pool with walkers with an HP override so none dies: 12 on an inner ring at 100 px
 * so Sight and Magnum Break have targets, the rest in a formation centred on the player's current
 * position so nothing is recycled. Turns invincibility on, tops the projectile pool up before
 * every frame (see topUpProjectiles) and forces the global skills flag plus the Sight and Magnum Break
 * flags on. Gives the player Sight L5 and Magnum Break L5, which stay owned afterwards. Runs `warmup`
 * untimed frames then `frames` timed frames through `stepFrame` (each a rendering game step) and
 * returns step-time percentiles. The debug overlay sleeps meanwhile: its text update would sit
 * right in p95. `enemies` is the active count after timing. Timing is CPU side (async GPU work
 * is not counted). Throws Error if the run has ended. Invincibility, pickup, the skill flags and
 * the overlay are restored even if a step throws.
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
  // A paused scene would bench nothing and report a near-zero p95.
  if (scene.pauseState.reason !== null) throw new Error('__test.bench called while paused');

  const manager = scene.game.scene;
  const overlayWasActive = manager.isActive(SCENE_KEYS.debugOverlay);
  if (overlayWasActive) manager.sleep(SCENE_KEYS.debugOverlay);
  const wasInvincible = isInvincible();
  const wasPickupEnabled = isPickupEnabled();
  // Gems collected mid-bench could open a level-up and pause the timed frames.
  setPickupEnabled(false);
  setInvincible(true);
  // The run requires Sight and Magnum Break activity, so force them on and restore afterwards.
  const skillsWereEnabled = areSkillsEnabled();
  const sightFlagWasOn = isSkillFlagOn('sight');
  const magnumBreakFlagWasOn = isSkillFlagOn('magnumBreak');
  setSkillsEnabled(true);
  setSkillEnabled('sight', true);
  setSkillEnabled('magnumBreak', true);

  const centreX = scene.player.x;
  const centreY = scene.player.y;
  const point: Vec2 = { x: 0, y: 0 };
  const poolSize = scene.enemies.totalCount();
  for (let slot = 0; slot < poolSize; slot++) {
    if (slot < INNER_RING_ENEMIES) innerRingPoint(slot, point);
    else benchFormationPoint(slot - INNER_RING_ENEMIES, point);
    point.x += centreX;
    point.y += centreY;
    if (scene.enemies.spawnAt('walker', point.x, point.y, BENCH_ENEMY_HP) === null) break;
  }

  // Stationary gems outside the pickup radius (formation radius >= 150 px): never collected, so
  // no level-up happens during the run.
  const gemCount = scene.gems.totalCount();
  for (let slot = 0; slot < gemCount; slot++) {
    benchFormationPoint(slot, point);
    scene.gems.drop(centreX + point.x, centreY + point.y, 1);
  }

  // Worst case for the area skills: 3 blades and a 120 px nova among 300 enemies.
  for (const id of ['sight', 'magnumBreak'] as const) {
    if (scene.skills.loadout.levelOf(id) === 0) scene.skills.loadout.addSkill(id);
    scene.skills.loadout.setLevel(id, 5);
  }
  scene.refreshLoadout();
  const novasBefore = scene.skills.nova.firedCount;
  const orbitHitsBefore = scene.skills.orbit.hitCount;

  const timings: number[] = new Array<number>(frames);
  let nextSlot = 0;
  let minProjectiles = Infinity;
  let minGems = Infinity;
  let minBlades = Infinity;
  let minDamageNumbers = Infinity;
  try {
    for (let i = 0; i < warmup; i++) {
      nextSlot = topUpProjectiles(scene, point, nextSlot);
      stepFrame();
    }
    for (let i = 0; i < frames; i++) {
      nextSlot = topUpProjectiles(scene, point, nextSlot);
      const startMs = performance.now();
      stepFrame();
      timings[i] = performance.now() - startMs;
      minProjectiles = Math.min(minProjectiles, scene.skills.projectiles.activeCount());
      minGems = Math.min(minGems, scene.gems.activeCount());
      minBlades = Math.min(minBlades, scene.skills.orbit.shownCount);
      minDamageNumbers = Math.min(minDamageNumbers, scene.damageNumbers.activeCount());
    }
  } finally {
    setInvincible(wasInvincible);
    setPickupEnabled(wasPickupEnabled);
    setSkillsEnabled(skillsWereEnabled);
    setSkillEnabled('sight', sightFlagWasOn);
    setSkillEnabled('magnumBreak', magnumBreakFlagWasOn);
    if (overlayWasActive) manager.wake(SCENE_KEYS.debugOverlay);
  }
  timings.sort((a, b) => a - b);

  return {
    frames,
    enemies: scene.enemies.activeCount(),
    projectiles: minProjectiles,
    gems: minGems,
    orbitBlades: minBlades,
    damageNumbers: minDamageNumbers,
    novas: scene.skills.nova.firedCount - novasBefore,
    orbitHits: scene.skills.orbit.hitCount - orbitHitsBefore,
    p50Ms: percentile(timings, 50),
    p95Ms: percentile(timings, 95),
    maxMs: percentile(timings, 100),
    separation: getLaunchOptions().separation,
  };
}
