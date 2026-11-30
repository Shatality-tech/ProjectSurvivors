import type Phaser from 'phaser';
import type { Separation } from '../data/world';
import type { Vec2 } from '../shared/vec2';
import type { StatusApplication, StatusId } from '../enemies/rules/statusTypes';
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
import { countVisibleOverlays } from './testApi/state/statusLookState';
import type { StatusLooksState } from './testApi/types';
import { SCENE_KEYS } from '../shared/sceneKeys';

/** Frame counts for a benchmark run. */
export interface BenchOptions {
  /** Timed frames (positive integer, default 600). */
  frames?: number;
  /** Untimed warm-up frames (integer >= 0, default 60). */
  warmup?: number;
  /**
   * Put slow, poison, vulnerable, weakened and root on half the walkers (plus freeze, stun or
   * sleep on a third each), refreshed every 60 frames, so every status look draws
   * (default false, so the standard bench stays comparable). Needs a warm-up of at least 30 frames.
   */
  statuses?: boolean;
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
  /** Lowest visible count of each status overlay after a timed frame (all 0 without statuses). */
  overlayMin: StatusLooksState['overlays'];
  /** Poison ticks delivered during warm-up and timed frames (0 without statuses). */
  statusTicks: number;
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
/** Pool slots 0..149 carry statuses in the status scenario. */
const STATUS_ENEMIES = 150;
/** First applies are spread over this many frames so poison ticks land evenly, not 150 at once. */
const STATUS_STAGGER_FRAMES = 30;
/** Each slot's statuses are refreshed this often (they last 2000 ms = 120 frames). */
const STATUS_REFRESH_FRAMES = 60;
const STATUS_DURATION_MS = 2000;
/** The statuses of the status scenario and their strengths. */
const BENCH_STATUSES: readonly { id: StatusId; strength: number }[] = [
  { id: 'slow', strength: 0.3 },
  { id: 'poison', strength: 2 },
  { id: 'vulnerable', strength: 0.2 },
  { id: 'weakened', strength: 0.3 },
  { id: 'root', strength: 0 },
];
/**
 * One more status per slot range so every look draws: freeze on 0..49, stun on 50..99, sleep on
 * 100..149 (the last block of `STATUS_ENEMIES`).
 */
const BENCH_LOOK_STATUSES: readonly StatusId[] = ['freeze', 'stun', 'sleep'];
const SLOTS_PER_LOOK_STATUS = 50;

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

/** Folds the current overlay counts into the running minimums. */
function foldOverlayMinimums(minimums: StatusLooksState['overlays'], scene: GameScene): void {
  const counts = countVisibleOverlays(scene.statusLooks);
  minimums.iceBlock = Math.min(minimums.iceBlock, counts.iceBlock);
  minimums.stunStars = Math.min(minimums.stunStars, counts.stunStars);
  minimums.sleepZ = Math.min(minimums.sleepZ, counts.sleepZ);
  minimums.provokeMark = Math.min(minimums.provokeMark, counts.provokeMark);
  minimums.snare = Math.min(minimums.snare, counts.snare);
}

/**
 * Applies the status set to every slot whose turn it is at the given frame: slot i first at frame
 * i % 30, then every 60 frames. Untimed: called between frames.
 */
function applyDueStatuses(scene: GameScene, application: StatusApplication, frame: number): void {
  const members = scene.enemies.members();
  for (let slot = 0; slot < STATUS_ENEMIES; slot++) {
    const firstFrame = slot % STATUS_STAGGER_FRAMES;
    if (frame < firstFrame || (frame - firstFrame) % STATUS_REFRESH_FRAMES !== 0) continue;
    const enemy = members[slot]!;
    for (let i = 0; i < BENCH_STATUSES.length; i++) {
      const status = BENCH_STATUSES[i]!;
      application.strength = status.strength;
      scene.applyStatus(enemy, status.id, application);
    }
    application.strength = 0;
    const lookStatus = BENCH_LOOK_STATUSES[Math.floor(slot / SLOTS_PER_LOOK_STATUS)]!;
    scene.applyStatus(enemy, lookStatus, application);
  }
  reapplyHitBrokenStatuses(scene, application);
}

/**
 * Puts freeze (slots 0..49) and sleep (slots 100..149) back before every frame. Bench bolts pierce
 * everything, so freeze breaks after 3 hits and sleep after 1; the 60-frame cadence alone would
 * leave no ice block or Zzz visible at times. Untimed: called between frames.
 */
function reapplyHitBrokenStatuses(scene: GameScene, application: StatusApplication): void {
  const members = scene.enemies.members();
  application.strength = 0;
  for (const status of ['freeze', 'sleep'] as const) {
    const first = BENCH_LOOK_STATUSES.indexOf(status) * SLOTS_PER_LOOK_STATUS;
    for (let slot = first; slot < first + SLOTS_PER_LOOK_STATUS; slot++) {
      scene.applyStatus(members[slot]!, status, application);
    }
  }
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
  const withStatuses = options.statuses ?? false;
  if (withStatuses && warmup < STATUS_STAGGER_FRAMES) {
    throw new RangeError(
      `Bench with statuses needs a warm-up of at least ${STATUS_STAGGER_FRAMES} frames`,
    );
  }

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
  const ticksBefore = scene.statusTicks;
  const application: StatusApplication = {
    durationMs: STATUS_DURATION_MS,
    strength: 0,
    sourceX: 0,
    sourceY: 0,
  };
  let frame = 0;

  const timings: number[] = new Array<number>(frames);
  let nextSlot = 0;
  let minProjectiles = Infinity;
  let minGems = Infinity;
  let minBlades = Infinity;
  let minDamageNumbers = Infinity;
  const overlayMin = {
    iceBlock: Infinity,
    stunStars: Infinity,
    sleepZ: Infinity,
    provokeMark: Infinity,
    snare: Infinity,
  };
  try {
    for (let i = 0; i < warmup; i++) {
      nextSlot = topUpProjectiles(scene, point, nextSlot);
      if (withStatuses) applyDueStatuses(scene, application, frame);
      frame++;
      stepFrame();
    }
    for (let i = 0; i < frames; i++) {
      nextSlot = topUpProjectiles(scene, point, nextSlot);
      if (withStatuses) applyDueStatuses(scene, application, frame);
      frame++;
      const startMs = performance.now();
      stepFrame();
      timings[i] = performance.now() - startMs;
      minProjectiles = Math.min(minProjectiles, scene.skills.projectiles.activeCount());
      minGems = Math.min(minGems, scene.gems.activeCount());
      minBlades = Math.min(minBlades, scene.skills.orbit.shownCount);
      minDamageNumbers = Math.min(minDamageNumbers, scene.damageNumbers.activeCount());
      foldOverlayMinimums(overlayMin, scene);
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
    overlayMin,
    statusTicks: scene.statusTicks - ticksBefore,
    p50Ms: percentile(timings, 50),
    p95Ms: percentile(timings, 95),
    maxMs: percentile(timings, 100),
    separation: getLaunchOptions().separation,
  };
}
