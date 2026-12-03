import { expect, type Page } from '@playwright/test';
import {
  grantXp,
  pickUpgrade,
  setInvincible,
  setNeutralStats,
  setPickup,
  setUpgradePool,
} from './runHooks';
import { takeUpgradeTimes } from './loadout';

// Local shapes of the slice 16 state additions and the spawn hp option
// (docs/slices/16-character-select-bash.md, "state() additions" and "Test API").

export interface StrikesState {
  fired: number;
  rolls: number;
  flashVisible: number;
  flashX: number;
  flashY: number;
}

export interface BashSkillState {
  id: string;
  level: number;
  damage: number;
  cooldownMs: number;
  count: number;
  pierce: number;
  range: number;
  speed: number;
  area: number;
}

export interface MenuCardState {
  name: string;
  character: string | null;
  locked: boolean;
}

export interface Slice16State {
  scene: string;
  ready: boolean;
  frames: number;
  elapsedMs: number;
  kills: number;
  paused: boolean;
  overlay: 'levelUp' | 'pause' | null;
  character: string | null;
  menu: { cards: MenuCardState[]; selected: number } | null;
  strikes: StrikesState | null;
  skills: BashSkillState[];
  player: { x: number; y: number; hp: number; maxHp: number; speed: number } | null;
  enemies: { active: number; total: number } | null;
  enemyList: { type: string; x: number; y: number; hp: number }[];
  statuses: { list: string[][]; boss: string[]; counts: Record<string, number> };
  feel: { damageNumbers: number; lastDamageText: string; flashing: number } | null;
  pools: { name: string; active: number; total: number }[];
  levelUp: { choices: { id: string; level: number }[] } | null;
  gameOver: { timeMs: number; kills: number; level: number } | null;
}

export const read = (page: Page): Promise<Slice16State> =>
  page.evaluate(() => window.__test!.state() as unknown as Slice16State);

/** Spawns `count` enemies at `at`, optionally with a starting HP (slice 16 `{ hp }` option). */
export const spawnWithHp = (
  page: Page,
  type: string,
  count: number,
  at: { x: number; y: number },
  hp?: number,
): Promise<number> =>
  page.evaluate(
    ({ type, count, at, hp }) =>
      (
        window.__test as unknown as {
          spawn(t: string, c: number, a?: { x: number; y: number }, o?: { hp?: number }): number;
        }
      ).spawn(type, count, at, hp === undefined ? undefined : { hp }),
    { type, count, at, hp },
  );

/** Roots every active regular enemy for `durationMs` so separation and chasing cannot move them. */
export const rootAll = (page: Page, durationMs = 20000): Promise<number> =>
  page.evaluate(
    (ms) =>
      (
        window.__test as unknown as {
          applyStatus(t: 'all', s: string, o?: { durationMs: number }): number;
        }
      ).applyStatus('all', 'root', { durationMs: ms }),
    durationMs,
  );

/**
 * The common slice 16 setup: `?test=1&seed=1&class=<id>`, ready, spawning off, pickup off, invincible
 * (default), player idle at (0, 0).
 */
export async function openClass(
  page: Page,
  character: 'knight' | 'wizard' = 'knight',
  invincible = true,
): Promise<void> {
  await page.goto(`/?test=1&seed=1&class=${character}`);
  await page.waitForFunction(() => window.__test?.ready === true);
  // Slice 43: neutral stats keep the pre-slice Knight numbers (base stats are tested in stats.spec.ts).
  if (character === 'knight') await setNeutralStats(page);
  await page.evaluate(() =>
    (window.__test as unknown as { setSpawning(on: boolean): void }).setSpawning(false),
  );
  await setPickup(page, false);
  await setInvincible(page, invincible);
}

/** Takes Bash upgrades until it is at `level` (2..5); leaves the overlay closed with the pool restored. */
export async function bringBashToLevel(page: Page, level: number): Promise<void> {
  await takeUpgradeTimes(page, 'bash', level - 1);
  await setUpgradePool(page, null);
  const skill = (await read(page)).skills.find((entry) => entry.id === 'bash');
  expect(skill?.level).toBe(level);
}

/** One level-up answered with card `index`: grants the XP for the next level and opens the overlay. */
export async function levelUpOnce(page: Page, index: number): Promise<string[]> {
  const before = await read(page);
  const xp = await page.evaluate(
    () => window.__test!.state() as unknown as { xpToNext: number; xp: number },
  );
  await grantXp(page, xp.xpToNext - xp.xp);
  await page.evaluate((ms) => window.__test!.step(ms), 100);
  const opened = await read(page);
  expect(opened.levelUp, `level-up ${before.frames}`).not.toBeNull();
  const ids = opened.levelUp!.choices.map((choice) => choice.id);
  await pickUpgrade(page, index);
  return ids;
}

/** One frame of a recorded run: run-clock ms, strikes fired / rolls so far, and which enemies are stunned. */
export interface FrameSample {
  t: number;
  fired: number;
  rolls: number;
  stunned: boolean[];
}

/**
 * Steps frame by frame (17 ms = one frame) for `durationMs` of run clock inside one page call, so a
 * long run needs one round trip, and records a sample after each frame.
 */
export function recordFrames(page: Page, durationMs: number): Promise<FrameSample[]> {
  return page.evaluate((ms) => {
    const api = window.__test!;
    const read = () =>
      api.state() as unknown as {
        elapsedMs: number;
        strikes: { fired: number; rolls: number };
        statuses: { list: string[][] };
      };
    const samples: FrameSample[] = [];
    const startMs = read().elapsedMs;
    for (let frame = 0; frame < 5000; frame++) {
      api.step(17);
      const s = read();
      samples.push({
        t: s.elapsedMs,
        fired: s.strikes.fired,
        rolls: s.strikes.rolls,
        stunned: s.statuses.list.map((list) => list.includes('stun')),
      });
      if (s.elapsedMs - startMs >= ms) break;
    }
    return samples;
  }, durationMs);
}
