import type { WaveRow } from '../enemies/rules/waveSchedule';

/** Wave table from design-numbers section 4, in stage ms (the time since the stage started). */
export const WAVES: readonly WaveRow[] = [
  { startMs: 0, spawnsPerSecond: 1.0, maxAlive: 20, mix: { walker: 100, swarmer: 0, brute: 0 } },
  {
    startMs: 30000,
    spawnsPerSecond: 1.5,
    maxAlive: 35,
    mix: { walker: 70, swarmer: 30, brute: 0 },
  },
  {
    startMs: 60000,
    spawnsPerSecond: 3.0,
    maxAlive: 70,
    mix: { walker: 50, swarmer: 50, brute: 0 },
  },
  {
    startMs: 120000,
    spawnsPerSecond: 3.5,
    maxAlive: 100,
    mix: { walker: 40, swarmer: 40, brute: 20 },
  },
  {
    startMs: 180000,
    spawnsPerSecond: 5.0,
    maxAlive: 150,
    mix: { walker: 30, swarmer: 45, brute: 25 },
  },
  {
    startMs: 240000,
    spawnsPerSecond: 5.0,
    maxAlive: 150,
    mix: { walker: 30, swarmer: 50, brute: 20 },
  },
];

/** Each stage's boss spawns once, at this stage time (4:00). */
export const BOSS_SPAWN_MS = 240000;

/** The stage enrages at this stage time (5:00): the boss and the spawns speed up. The run never ends by time. */
export const ENRAGE_AT_MS = 300000;
