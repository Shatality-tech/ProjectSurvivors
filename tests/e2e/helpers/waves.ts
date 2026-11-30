import { expect, type Page } from '@playwright/test';
import {
  open,
  setInvincible,
  setPickup,
  setWeapons,
  state as progressionState,
  type ProgressionState,
} from './runHooks';

// Local shapes of the slice 06 state additions (docs/slices/06-waves-boss-win-lose.md, "Test hooks").
// Kept local, like the earlier slice specs, so these files do not depend on debug/testApi/types.ts typing.

export interface EnemyTypeCounts {
  walker: number;
  swarmer: number;
  brute: number;
}
export interface BossState {
  alive: boolean;
  hp: number;
  x: number;
  y: number;
  spawns: number;
  recycled: number;
}
export interface RunSummaryState {
  outcome: 'won' | 'died' | 'timeUp';
  timeMs: number;
  kills: number;
  level: number;
}
export type WaveState = Omit<ProgressionState, 'gameOver'> & {
  enemyTypes: EnemyTypeCounts | null;
  boss: BossState | null;
  gameOver: RunSummaryState | null;
};

export const state = (page: Page): Promise<WaveState> =>
  progressionState(page) as unknown as Promise<WaveState>;

/**
 * Common slice 06 setup: fresh page at seed 1, ready, player invincible and idle at (0, 0).
 * Spawning is left ON (the AC-2 default); callers turn it off with setSpawning.
 */
export async function openWave(page: Page, query = '?test=1&seed=1'): Promise<void> {
  await open(page, query, false);
  await setInvincible(page, true);
}

/** Weapons, gem pickup and the regular spawner all off: only the boss logic is left running. */
export async function quietRun(page: Page): Promise<void> {
  await setWeapons(page, false);
  await setPickup(page, false);
  await page.evaluate(() =>
    (window.__test as unknown as { setSpawning(on: boolean): void }).setSpawning(false),
  );
}

export const setSpawning = (page: Page, on: boolean) =>
  page.evaluate(
    (v) => (window.__test as unknown as { setSpawning(on: boolean): void }).setSpawning(v),
    on,
  );

/** The boss part of state(); fails if state() has none (before ready). */
export async function bossOf(page: Page): Promise<BossState> {
  const boss = (await state(page)).boss;
  expect(boss).not.toBeNull();
  return boss!;
}

/** Distance between the boss and the player; the boss must be alive. */
export async function bossDistance(page: Page): Promise<number> {
  const s = await state(page);
  expect(s.boss!.alive).toBe(true);
  return Math.hypot(s.boss!.x - s.player!.x, s.boss!.y - s.player!.y);
}
