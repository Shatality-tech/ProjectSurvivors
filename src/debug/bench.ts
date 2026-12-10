import type Phaser from 'phaser';
import { BOSSES } from '../data/bosses';
import { ENEMIES } from '../data/enemies';
import type { Separation } from '../data/world';
import type { Vec2 } from '../shared/vec2';
import type { StatusApplication, StatusId } from '../enemies/rules/statusTypes';
import type { GameScene } from '../run/GameScene';
import { setUpBenchBuild, type BenchBuild } from './benchBuilds';
import {
  BENCH_EVENT_MIN_WARMUP_FRAMES,
  BENCH_EVENT_RESERVED_SLOTS,
  BENCH_SECOND_SWARM_FRAME,
  fireBenchEvents,
} from './benchEvents';
import { benchFormationPoint, putWalkersBack, walkerPoint } from './benchFormation';
import { getLaunchOptions } from '../shared/launchOptions';
import {
  areSkillsEnabled,
  isInvincible,
  isPickupEnabled,
  setInvincible,
  setPickupEnabled,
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
  /**
   * The skills the player runs with: `wizard` Sight + Magnum Break at level 5 (default), `knight`
   * the 7 evolved Knight skills at max level (Bash swapped for Sonic Wave), with walkers put back
   * in reach every 60 frames.
   */
  build?: BenchBuild;
  /**
   * Fill 256 regular slots instead of the whole pool, then fire a ring of 24 and a swarm of 20 at
   * the start of the timed frames and the swarm again once the first has left (frame 420). Event
   * enemies get the bench HP (default false).
   */
  events?: boolean;
  /**
   * Spawn the Golden Thief Bug (bench HP, so a kill never clears the stage) 300 px east of the player at the start of the timed frames, so its
   * skill machine, telegraph and dash run on the standard field (default false). The full pool
   * leaves its brood no room.
   */
  boss?: boolean;
  /**
   * With `boss`: spawn the boss at phase 2 HP (400, half its 800) so Power Up and Fire Wall run,
   * and raise it to the bench HP after the first timed frame (the phase stays) so it never dies
   * (default false).
   */
  bossPhase2?: boolean;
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
  /** The build that ran. */
  build: BenchBuild;
  /** Strike skill hits during warm-up and timed frames (0 in the wizard build). */
  strikes: number;
  /** Line skill casts during warm-up and timed frames (0 in the wizard build). */
  lineCasts: number;
  /** Cone skill casts (0 in the wizard build). */
  coneCasts: number;
  /** Boomerang throws (0 in the wizard build). */
  boomerangThrows: number;
  /** Landing blasts of launched enemies (0 in the wizard build). */
  landingBlasts: number;
  /** Highest visible Provoke mark count after a timed frame (0 in the wizard build). */
  provokeMarksMax: number;
  /** Skill call-outs shown during warm-up and timed frames. */
  callOuts: number;
  /** Event enemies spawned during warm-up and timed frames (0 without `events`). */
  eventSpawned: number;
  /** Crossing swarm members that left during warm-up and timed frames (0 without `events`). */
  eventLeft: number;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
  separation: Separation;
}

/** HP the phase 2 bench boss spawns with: exactly at the phase 2 fraction of its HP. */
const BENCH_PHASE_2_BOSS_HP = ENEMIES.goldenThiefBug.hp * BOSSES.goldenThiefBug!.phase2HpFraction;

/** How far from the player the bench's boss spawns, px. */
const BENCH_BOSS_DISTANCE_PX = 300;

const DEFAULT_FRAMES = 600;
const DEFAULT_WARMUP = 60;
/** Bench enemies cannot be killed, so all 300 stay alive for the whole run. */
const BENCH_ENEMY_HP = 1e9;
/** Bench bolts pierce everything and fly their full range. */
const BENCH_PROJECTILE_HITS = 1e9;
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
/** The Knight build puts walkers back on their points this often (knockback pushes them out of reach). */
const WALKER_RESET_FRAMES = 60;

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
 * every frame (see topUpProjectiles) and forces the global skills flag plus the build's skill flags
 * on. Gives the player the build's skills at L5 (see benchBuilds.ts), which stay owned afterwards. Runs `warmup`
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
  const withEvents = options.events ?? false;
  // Events fire only once the stage name banner is gone, so the event banner never replaces it.
  const warmup = Math.max(
    options.warmup ?? DEFAULT_WARMUP,
    withEvents ? BENCH_EVENT_MIN_WARMUP_FRAMES : 0,
  );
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
  // The run requires the build's skills to be active, so force the global flag on and restore it.
  const skillsWereEnabled = areSkillsEnabled();
  setSkillsEnabled(true);

  const build = options.build ?? 'wizard';
  const centreX = scene.player.x;
  const centreY = scene.player.y;
  const centre: Vec2 = { x: centreX, y: centreY };
  const point: Vec2 = { x: 0, y: 0 };
  const poolSize = scene.enemies.totalCount();
  const formationSize = withEvents ? poolSize - BENCH_EVENT_RESERVED_SLOTS : poolSize;
  for (let slot = 0; slot < formationSize; slot++) {
    walkerPoint(slot, build, point);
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

  const buildRun = setUpBenchBuild(scene, build);
  const novasBefore = scene.skills.nova.firedCount;
  const orbitHitsBefore = scene.skills.orbit.hitCount;
  const ticksBefore = scene.statusTicks;
  const eventSpawnedBefore = scene.waveEvents.spawned;
  const eventLeftBefore = scene.enemies.crossedOutCount;
  const application: StatusApplication = {
    durationMs: STATUS_DURATION_MS,
    strength: 0,
    sourceX: 0,
    sourceY: 0,
  };
  let frame = 0;

  const timings: number[] = new Array<number>(frames);
  let nextSlot = 0;
  let secondSwarmFired = false;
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
      if (buildRun.keepsWalkersInReach && frame % WALKER_RESET_FRAMES === 0) {
        putWalkersBack(scene, build, point, centre);
      }
      frame++;
      stepFrame();
    }
    for (let i = 0; i < frames; i++) {
      if (withEvents && i === 0) fireBenchEvents(scene, true, BENCH_ENEMY_HP);
      if (options.boss === true && i === 0) {
        scene.enemies.spawnAt(
          'goldenThiefBug',
          centreX + BENCH_BOSS_DISTANCE_PX,
          centreY,
          options.bossPhase2 === true ? BENCH_PHASE_2_BOSS_HP : BENCH_ENEMY_HP,
        );
      }
      if (withEvents && !secondSwarmFired && i >= BENCH_SECOND_SWARM_FRAME) {
        secondSwarmFired = true;
        fireBenchEvents(scene, false, BENCH_ENEMY_HP);
      }
      nextSlot = topUpProjectiles(scene, point, nextSlot);
      if (withStatuses) applyDueStatuses(scene, application, frame);
      if (buildRun.keepsWalkersInReach && frame % WALKER_RESET_FRAMES === 0) {
        putWalkersBack(scene, build, point, centre);
      }
      frame++;
      const startMs = performance.now();
      stepFrame();
      timings[i] = performance.now() - startMs;
      // The first step latched phase 2 at the low HP; from now on the boss cannot be killed.
      if (options.bossPhase2 === true && i === 0) {
        const boss = scene.enemies.boss;
        // The phase latches in a step, so check it took before the HP goes up.
        if (!boss.active || boss.brain?.phase !== 2) {
          throw new Error('Bench boss is not in phase 2 after its first step');
        }
        boss.hp = BENCH_ENEMY_HP;
      }
      minProjectiles = Math.min(minProjectiles, scene.skills.projectiles.activeCount());
      minGems = Math.min(minGems, scene.gems.activeCount());
      minBlades = Math.min(minBlades, scene.skills.orbit.shownCount);
      minDamageNumbers = Math.min(minDamageNumbers, scene.damageNumbers.activeCount());
      foldOverlayMinimums(overlayMin, scene);
      buildRun.afterTimedFrame();
    }
  } finally {
    setInvincible(wasInvincible);
    setPickupEnabled(wasPickupEnabled);
    setSkillsEnabled(skillsWereEnabled);
    buildRun.restore();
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
    build,
    eventSpawned: scene.waveEvents.spawned - eventSpawnedBefore,
    eventLeft: scene.enemies.crossedOutCount - eventLeftBefore,
    ...buildRun.report(),
    p50Ms: percentile(timings, 50),
    p95Ms: percentile(timings, 95),
    maxMs: percentile(timings, 100),
    separation: getLaunchOptions().separation,
  };
}
