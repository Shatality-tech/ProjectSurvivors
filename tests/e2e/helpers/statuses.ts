import type { Page } from '@playwright/test';
import { setNeutralStats, setPickup, type ProgressionState } from './runHooks';
import { setSkillOn, type LoadoutState } from './loadout';

// Local shapes of the slice 14 test hook and state addition (docs/slices/14-enemy-statuses.md, "Test API").

export type StatusName =
  | 'knockback'
  | 'slow'
  | 'root'
  | 'freeze'
  | 'stun'
  | 'poison'
  | 'burn'
  | 'blind'
  | 'vulnerable'
  | 'weakened'
  | 'sleep';

export type StatusTargetArg = number | 'all' | 'boss';

export interface StatusOptions {
  durationMs?: number;
  strength?: number;
  damagePerTick?: number;
  distance?: number;
  sourceX?: number;
  sourceY?: number;
}

export interface StatusesState {
  list: string[][];
  boss: string[];
  counts: Record<StatusName, number>;
}

export type StatusRunState = Omit<LoadoutState, 'enemies' | 'player'> & {
  player: {
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    speed: number;
    invulnerable: boolean;
  } | null;
  feel: { shaking: boolean } | null;
  enemies: { active: number; total: number; recycled: number } | null;
  statuses: StatusesState;
  boss: { alive: boolean; hp: number; x: number; y: number; spawns: number; recycled: number };
  ready: boolean;
  paused: boolean;
};

export const statusState = (page: Page): Promise<StatusRunState> =>
  page.evaluate(() => window.__test!.state() as unknown as StatusRunState);

/** Applies a status through the test hook; returns how many enemies it took effect on. */
export const applyStatus = (
  page: Page,
  targetArg: StatusTargetArg,
  status: StatusName,
  options?: StatusOptions,
): Promise<number> =>
  page.evaluate(
    ({ targetArg, status, options }) =>
      (
        window.__test as unknown as {
          applyStatus(t: StatusTargetArg, s: string, o?: StatusOptions): number;
        }
      ).applyStatus(targetArg, status, options),
    { targetArg, status, options },
  );

/** The common slice 14 setup: quiet run (invincible, spawning off), Fire Bolt off, pickup off. */
export async function openForStatuses(
  page: Page,
  query = '?test=1&seed=1',
  invincible = true,
): Promise<void> {
  await page.goto('/' + query);
  await page.waitForFunction(() => window.__test?.ready === true);
  if (query.includes('class=knight')) await setNeutralStats(page); // slice 43: pre-slice Knight numbers
  await page.evaluate((inv) => {
    const api = window.__test as unknown as {
      setInvincible(on: boolean): void;
      setSpawning(on: boolean): void;
    };
    api.setInvincible(inv);
    api.setSpawning(false);
  }, invincible);
  await setSkillOn(page, false, 'fireBolt');
  await setPickup(page, false);
}

export type { ProgressionState };
