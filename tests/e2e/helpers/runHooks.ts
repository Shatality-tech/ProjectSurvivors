import { expect, type Page } from '@playwright/test';
import { totalXpToReach } from '../../../src/progression/rules/xpCurve';

// Local shapes of the slice 05 hook API and state additions (docs/slices/05-progression-pause.md).
// Kept local, like the earlier slice specs, so these files do not depend on debug/testApi/types.ts typing.

export interface UpgradeChoiceState {
  id: string;
  level: number;
}
export interface SkillState {
  id: string;
  level: number;
  damage: number;
  cooldownMs: number;
  count: number;
  pierce: number;
}
export interface ProgressionState {
  scene: string;
  frames: number;
  elapsedMs: number;
  kills: number;
  level: number;
  xp: number;
  xpToNext: number;
  paused: boolean;
  overlay: 'levelUp' | 'pause' | null;
  levelUp: { choices: UpgradeChoiceState[] } | null;
  gems: { active: number; total: number; xpTotal: number } | null;
  skills: SkillState[];
  player: { x: number; y: number; hp: number; maxHp: number } | null;
  enemies: { active: number; total: number } | null;
  projectiles: { active: number; total: number } | null;
  pools: { name: string; active: number; total: number }[];
  gameOver: { timeMs: number; kills: number; level: number } | null;
}
export interface ProgressionApi {
  grantXp(amount: number): void;
  pickUpgrade(index: number): void;
  dropGem(x: number, y: number, xp: number): void;
  setPickup(on: boolean): void;
  setSkills(on: boolean): void;
  setSpawning(on: boolean): void;
  setInvincible(on: boolean): void;
  setUpgradePool(ids: string[] | null): void;
  setMove(x: number, y: number): void;
  spawn(type: string, count: number, at?: { x: number; y: number }): number;
}

/** Opens the game and waits for ready. With `quiet`: invincible, spawning off (the common AC setup). */
export async function open(
  page: Page,
  query = '?test=1&seed=1',
  quiet = true,
  neutralStats = true,
): Promise<void> {
  await page.goto('/' + query);
  await page.waitForFunction(() => window.__test?.ready === true);
  // Slice 43: the Knight starts with base stats; pre-slice specs assert the all-1s numbers.
  if (neutralStats && query.includes('class=knight')) await setNeutralStats(page);
  if (quiet) {
    await page.evaluate(() => {
      const api = window.__test as unknown as ProgressionApi;
      api.setInvincible(true);
      api.setSpawning(false);
    });
  }
}

export const step = (page: Page, ms: number) => page.evaluate((m) => window.__test!.step(m), ms);
export const state = (page: Page): Promise<ProgressionState> =>
  page.evaluate(() => window.__test!.state() as unknown as ProgressionState);
export const setSkills = (page: Page, on: boolean) =>
  page.evaluate((v) => (window.__test as unknown as ProgressionApi).setSkills(v), on);
/** Restricts which catalog entries level-ups may offer (slice 07); null restores the full catalog. */
export const setUpgradePool = (page: Page, ids: string[] | null) =>
  page.evaluate((v) => (window.__test as unknown as ProgressionApi).setUpgradePool(v), ids);
export const setPickup = (page: Page, on: boolean) =>
  page.evaluate((v) => (window.__test as unknown as ProgressionApi).setPickup(v), on);
export const setInvincible = (page: Page, on: boolean) =>
  page.evaluate((v) => (window.__test as unknown as ProgressionApi).setInvincible(v), on);
export const setMove = (page: Page, x: number, y: number) =>
  page.evaluate(({ x, y }) => (window.__test as unknown as ProgressionApi).setMove(x, y), { x, y });
export const grantXp = (page: Page, amount: number) =>
  page.evaluate((n) => (window.__test as unknown as ProgressionApi).grantXp(n), amount);
export const pickUpgrade = (page: Page, index: number) =>
  page.evaluate((i) => (window.__test as unknown as ProgressionApi).pickUpgrade(i), index);
export const dropGem = (page: Page, x: number, y: number, xp: number) =>
  page.evaluate(({ x, y, xp }) => (window.__test as unknown as ProgressionApi).dropGem(x, y, xp), {
    x,
    y,
    xp,
  });
export const spawn = (page: Page, type: string, count: number, at?: { x: number; y: number }) =>
  page.evaluate(
    ({ type, count, at }) => (window.__test as unknown as ProgressionApi).spawn(type, count, at),
    { type, count, at },
  );

/** Index of the first choice with `id` in the open level-up overlay; fails if none or no overlay. */
export async function choiceIndex(page: Page, id: string): Promise<number> {
  const s = await state(page);
  expect(s.levelUp).not.toBeNull();
  const index = s.levelUp!.choices.findIndex((choice) => choice.id === id);
  expect(index).toBeGreaterThanOrEqual(0);
  return index;
}

/** Picks the Bolt card of the open level-up overlay. */
export async function pickFireBolt(page: Page): Promise<void> {
  await pickUpgrade(page, await choiceIndex(page, 'fireBolt'));
}

/** Console errors and uncaught page errors collected so far. */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

/**
 * Brings Bolt to level 5: grantXp(totalXpToReach(5)) gives 4 level-ups, each answered with the Bolt card, then one
 * step so the run resumes. Leaves the overlay closed.
 */
export async function bringFireBoltToLevel5(page: Page): Promise<void> {
  await setUpgradePool(page, ['fireBolt']);
  await grantXp(page, totalXpToReach(5));
  await step(page, 100);
  for (let pick = 0; pick < 4; pick++) {
    await pickFireBolt(page);
  }
  await step(page, 100);
}

/** The six stat ids in the order of the slice 43 UI (STR AGI VIT INT DEX LUK). */
export const STAT_IDS = ['str', 'agi', 'vit', 'int', 'dex', 'luk'] as const;
export type StatId = (typeof STAT_IDS)[number];
export type StatValuesInput = Record<StatId, number>;

/** All six stats at 1: no effect (slice 43 "Effective points" = value - 1), the pre-slice Knight. */
export const NEUTRAL_STATS: StatValuesInput = { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 };

interface StatsApi {
  setStats(values: StatValuesInput | null): void;
  spendStat(id: string): boolean;
}

/** Slice 43 hook: overrides the class base stats (null = the class's own). Ignored for a class without stats. */
export const setStats = (page: Page, values: StatValuesInput | null) =>
  page.evaluate((v) => (window.__test as unknown as StatsApi).setStats(v), values);

/** Puts the run on all-1s stats so effects are neutral (pre-slice numbers). */
export const setNeutralStats = (page: Page) => setStats(page, NEUTRAL_STATS);

/** Slice 43 hook: spends a point on a stat as the level-up overlay button does; false when unaffordable. */
export const spendStat = (page: Page, id: string): Promise<boolean> =>
  page.evaluate((i) => (window.__test as unknown as StatsApi).spendStat(i), id);
