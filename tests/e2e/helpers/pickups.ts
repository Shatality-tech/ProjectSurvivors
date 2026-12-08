import { expect, type Page } from '@playwright/test';
import { open, setInvincible, setMove, setPickup, setSkills, step } from './runHooks';
import { setSpawning, setStage, stepFrames } from './waves';

// Slice 15c helpers (docs/slices/15c-elite-chest-pickups.md). Local shapes of the state additions
// and the `dropPickup` hook, like the earlier slice helpers, so the specs do not depend on
// debug/testApi/types.ts typing.

export type PickupKindName =
  'redPotion' | 'yggdrasilBerry' | 'awakeningPotion' | 'battleManual' | 'gemVacuum';

export interface EliteState {
  spawned: boolean;
  alive: boolean;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  radius: number;
}

export interface PickupsState {
  scene: string;
  frames: number;
  elapsedMs: number;
  kills: number;
  level: number;
  xp: number;
  xpToNext: number;
  paused: boolean;
  overlay: 'levelUp' | 'pause' | null;
  player: { x: number; y: number; hp: number; maxHp: number } | null;
  enemyList: { type: string; x: number; y: number; hp: number }[];
  enemies: { active: number } | null;
  boss: { alive: boolean; hp: number; spawns: number } | null;
  gems: { active: number; total: number; xpTotal: number } | null;
  stage: { index: number; stageMs: number; transition: 'clear' | 'name' | null };
  stats: { points: number };
  skills: { id: string; cooldownMs: number }[];
  strikes: { fired: number } | null;
  callOut: { text: string; shownCount: number } | null;
  audio: { played: Record<string, number> } | null;
  pools: { name: string; active: number; total: number }[];
  elite: EliteState;
  chests: { x: number; y: number }[];
  pickups: { kind: string; x: number; y: number }[];
  pickupBuffs: { awakeningMs: number; battleManualMs: number };
  pickupCooldownScale: number;
  levelUp: {
    choices: { id: string; level: number }[];
    evolution: string | null;
    chest: boolean;
    rerolls: number;
    banishes: number;
  } | null;
  statuses: {
    elite?: string[];
    looks: {
      elite?: { tint?: number | 'flash' | null } | null;
      eliteTint?: number | 'flash' | null;
    };
  };
}

export const read = (page: Page): Promise<PickupsState> =>
  page.evaluate(() => window.__test!.state() as unknown as PickupsState);

export const dropPickup = (page: Page, kind: string, x: number, y: number) =>
  page.evaluate(
    ({ kind, x, y }) =>
      (
        window.__test as unknown as { dropPickup(k: string, x: number, y: number): void }
      ).dropPickup(kind, x, y),
    { kind, x, y },
  );

/** Error name thrown by `dropPickup` ('ok' when it did not throw). */
export const dropPickupError = (page: Page, kind: unknown): Promise<string> =>
  page.evaluate((value) => {
    try {
      (
        window.__test as unknown as { dropPickup(k: unknown, x: number, y: number): void }
      ).dropPickup(value, 0, 0);
      return 'ok';
    } catch (error) {
      return (error as Error).name;
    }
  }, kind);

export const spawnEnemy = (
  page: Page,
  type: string,
  count: number,
  at?: { x: number; y: number },
  hp?: number,
): Promise<number> =>
  page.evaluate(
    ({ type, count, at, hp }) =>
      (
        window.__test as unknown as {
          spawn(t: string, c: number, a?: { x: number; y: number }, o?: { hp: number }): number;
        }
      ).spawn(type, count, at, hp === undefined ? undefined : { hp }),
    { type, count, at, hp },
  );

export const setStats = (page: Page, values: number[] | null) =>
  page.evaluate(
    (v) => (window.__test as unknown as { setStats(v: number[] | null): void }).setStats(v),
    values,
  );

/**
 * A quiet Knight run on neutral stats: skills off, gem pickup off, spawning off, invincible, idle
 * at (0, 0). Pass `character: 'wizard'` for a class without stats (no INT XP bonus).
 */
export async function openQuiet(
  page: Page,
  character: 'knight' | 'wizard' = 'knight',
  query = `?test=1&seed=1&class=${character}`,
): Promise<void> {
  await open(page, query, true);
  await setSkills(page, false);
  await setPickup(page, false);
  await setSpawning(page, false);
  await setInvincible(page, true);
  await setMove(page, 0, 0);
}

/** Like `openQuiet` but gems are collected (gem pickup on), for XP and vacuum cases. */
export async function openQuietWithGems(page: Page, character: 'knight' | 'wizard'): Promise<void> {
  await openQuiet(page, character);
  await setPickup(page, true);
}

/**
 * Drops a pickup on the idle player and steps 3 frames so it is collected. Fails when it was not.
 */
export async function collect(page: Page, kind: string, at = { x: 0, y: 0 }): Promise<void> {
  const before = (await read(page)).pickups.length;
  await dropPickup(page, kind, at.x, at.y);
  expect((await read(page)).pickups.length).toBe(before + 1);
  await stepFrames(page, 3);
  expect((await read(page)).pickups.length, `${kind} should be collected`).toBe(before);
}

/**
 * Hurts the Knight: a Tarou hit lands on the idle player until at least `minLoss` HP are gone,
 * then invincibility is back on and `setStage(1)` removes the enemy. Returns the HP left. A
 * chaser, not a Thief Bug Male: that one charges (slice 44), which would make the hit timing depend
 * on the charge cycle. The 100000 HP keeps it alive on the player (Tarou contact damage 8).
 */
export async function wound(page: Page, minLoss: number): Promise<number> {
  await setInvincible(page, false);
  expect(await spawnEnemy(page, 'tarou', 1, { x: 0, y: 0 }, 100000)).toBe(1);
  for (let i = 0; i < 200; i++) {
    await step(page, 50);
    const s = await read(page);
    if (s.player!.maxHp - s.player!.hp >= minLoss) break;
  }
  await setInvincible(page, true);
  await setStage(page, 1);
  const s = await read(page);
  expect(s.player!.maxHp - s.player!.hp).toBeGreaterThanOrEqual(minLoss);
  return s.player!.hp;
}

/** The frame count of stage time 120000 (the elite). */
export const ELITE_FRAMES = 7200;

/**
 * Quiet run stepped to one frame before the elite is due (stage time 119983 ms). Spawning stays
 * off until `spawnOn`, so the field holds only what the test puts there.
 */
export async function stepToJustBeforeElite(page: Page): Promise<void> {
  await stepFrames(page, ELITE_FRAMES - 1);
}

/** Turns spawning on for exactly one frame (the elite respects the flag) and off again. */
export async function pulseSpawning(page: Page): Promise<void> {
  await setSpawning(page, true);
  await stepFrames(page, 1);
  await setSpawning(page, false);
}
