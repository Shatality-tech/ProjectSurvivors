import { CHARACTER_PICKS, isCharacterId, type CharacterId } from '../data/characters';
import type { Separation } from '../data/world';

export interface LaunchParams {
  test: boolean;
  /** Seed from the URL, or 1 when absent or invalid. */
  seed: number;
  /** True only when a valid seed param was parsed. */
  seedProvided: boolean;
  /** bench=1 (only acts together with test=1, see main.ts). */
  bench: boolean;
  /** sep=none|arcade, anything else null. */
  separation: Separation | null;
}

/** `test` only for test=1. seed: decimal integer in [0, 4294967295], else 1. */
export function parseLaunchParams(search: string): LaunchParams {
  const query = new URLSearchParams(search);
  const rawSeed = query.get('seed');
  let seed = 1;
  let seedProvided = false;
  if (rawSeed !== null && /^\d+$/.test(rawSeed)) {
    const parsed = Number(rawSeed);
    if (parsed <= 4294967295) {
      seed = parsed;
      seedProvided = true;
    }
  }
  const rawSeparation = query.get('sep');
  const separation: Separation | null =
    rawSeparation === 'none' || rawSeparation === 'arcade' ? rawSeparation : null;
  return {
    test: query.get('test') === '1',
    seed,
    seedProvided,
    bench: query.get('bench') === '1',
    separation,
  };
}

/**
 * Whether the run starts on the menu: always in production (no test=1), and in test mode only
 * with menu=1. Separate from `LaunchParams` on purpose (tests assert that object's exact shape).
 */
export function wantsMenu(search: string): boolean {
  const params = new URLSearchParams(search);
  return params.get('test') !== '1' || params.get('menu') === '1';
}

/**
 * Whether Boot shows the "Click to begin" screen first (so the first gesture can unlock audio):
 * everywhere except test mode. Separate from `LaunchParams` for the same exact-shape reason.
 */
export function wantsClickToBegin(search: string): boolean {
  return new URLSearchParams(search).get('test') !== '1';
}

/** Lowest and highest level `level=N` may start a run at. */
const START_LEVEL_RANGE = { min: 2, max: 100 } as const;

/**
 * The level a run starts at: N for `level=N` (a plain integer in 2..100) in test mode or on a dev
 * build, else 1. Anything else (empty, decimals, exponents, out of range) is ignored. Separate from
 * `LaunchParams` for the same exact-shape reason.
 */
export function startLevelFromUrl(search: string, devBuild: boolean): number {
  const query = new URLSearchParams(search);
  if (!devBuild && query.get('test') !== '1') return 1;
  const raw = query.get('level');
  if (raw === null || !/^\d+$/.test(raw)) return 1;
  const level = Number(raw);
  const inRange = level >= START_LEVEL_RANGE.min && level <= START_LEVEL_RANGE.max;
  return inRange ? level : 1;
}

/**
 * The class named by `class=<id>`, only in test mode (`test=1`) and only for a class on an
 * unlocked menu card; null otherwise. It applies only to runs that skip the menu (test mode without
 * `menu=1`): the menu resets its highlight to Knight and overwrites the URL choice. Null otherwise (production always goes through the menu). Separate from
 * `LaunchParams` for the same exact-shape reason.
 */
export function characterFromUrl(search: string): CharacterId | null {
  const query = new URLSearchParams(search);
  if (query.get('test') !== '1') return null;
  const value = query.get('class');
  if (value === null || !isCharacterId(value)) return null;
  const isUnlocked = CHARACTER_PICKS.some((pick) => pick.character === value);
  return isUnlocked ? value : null;
}
