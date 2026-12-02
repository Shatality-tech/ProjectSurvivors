import { expect, type Page } from '@playwright/test';
import { read } from './bash';
import { step } from './runHooks';

// Local shapes of the slice 19c state additions (docs/slices/19c-knight-pool-cone-bounce-proc.md,
// "Test API"): cones, bounces, procs, strikes.launchTrailsVisible and aim.

export const FRAME_MS = 17;
export const HUGE_HP = 100000;

export interface PoolState {
  elapsedMs: number;
  frames: number;
  overlay: 'levelUp' | 'pause' | null;
  scene: string;
  player: {
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    invulnerable: boolean;
  } | null;
  enemyList: { type: string; x: number; y: number; hp: number }[];
  skills: {
    id: string;
    level: number;
    damage: number;
    cooldownMs: number;
    count: number;
    range: number;
    speed: number;
    area: number;
  }[];
  strikes: { fired: number; launchTrailsVisible: number } | null;
  cones: { fired: number; hits: number; looksVisible: number } | null;
  bounces: { thrown: number; hits: number; active: number } | null;
  procs: { rolls: number; blocks: number; flashesVisible: number } | null;
  aim: { x: number; y: number } | null;
  boss: { alive: boolean; hp: number; x: number; y: number } | null;
  buffs: { skill: string; active: boolean }[] | null;
  feel: { shaking: boolean; damageNumbers: number } | null;
  pools: { name: string; active: number; total: number }[];
  audio: { played: Record<string, number> } | null;
  gameOver: unknown;
}

export const poolState = (page: Page): Promise<PoolState> =>
  read(page) as unknown as Promise<PoolState>;

/** The skill entry with `id` in state().skills; fails if not owned. */
export async function skillOf(page: Page, id: string) {
  const skill = (await poolState(page)).skills.find((entry) => entry.id === id);
  expect(skill, `skill ${id} owned`).toBeDefined();
  return skill!;
}

/** Steps one frame at a time until `done(state)` holds, at most `maxFrames`; returns that state. */
export async function stepUntil(
  page: Page,
  done: (state: PoolState) => boolean,
  maxFrames: number,
): Promise<PoolState> {
  let latest = await poolState(page);
  for (let frame = 0; frame < maxFrames && !done(latest); frame++) {
    await step(page, FRAME_MS);
    latest = await poolState(page);
  }
  return latest;
}

/** Presses the movement for `ms` and then releases it (the player stops at once). */
export async function moveFor(page: Page, x: number, y: number, ms: number): Promise<void> {
  await page.evaluate(({ x, y }) => window.__test!.setMove(x, y), { x, y });
  await step(page, ms);
  await page.evaluate(() => window.__test!.setMove(0, 0));
  await step(page, 100);
}
