import { expect, type Page } from '@playwright/test';
import {
  grantXp,
  pickUpgrade,
  setInvincible,
  setNeutralStats,
  setPickup,
  setUpgradePool,
  step,
} from './runHooks';
import { spawnWithHp } from './bash';
import { setSkillOn, takeUpgradeTimes } from './loadout';
import { FRAME_MS, HUGE_HP, rootEnemies } from './spear';

// Shared setup of the slice 19e specs (docs/slices/19e-union-frenzy-ignition-death-bound.md,
// "Test API (state())"). Shapes are local, like the earlier slices, so they do not depend on
// debug/testApi/types.ts.

export { FRAME_MS, HUGE_HP };

export interface UnionState {
  scene: string;
  elapsedMs: number;
  overlay: 'levelUp' | 'pause' | null;
  invulnerabilityMs: number;
  evolutions: string[];
  passives: Record<string, number> | null;
  player: { x: number; y: number; hp: number; maxHp: number; invulnerable: boolean } | null;
  skills: {
    id: string;
    level: number;
    damage: number;
    cooldownMs: number;
    range: number;
    evolved?: boolean;
  }[];
  enemyList: { type: string; x: number; y: number; hp: number }[];
  statuses: { list: string[][]; boss: string[] };
  levelUp: { choices: { id: string; level: number }[]; evolution: string | null } | null;
  gameOver: unknown;
  strikes: { fired: number } | null;
  buffs:
    | {
        skill: string;
        trigger: string;
        active: boolean;
        untilMs: number;
        readyAtMs: number;
        pulses: number;
        auraVisible: boolean;
      }[]
    | null;
  /** Top-level: any Frenzy-style active bonus is on. */
  activeBonusOn: boolean;
  timedBonuses: { skill: string; active: boolean; glowVisible: boolean }[] | null;
  nova: { blockBursts: number } | null;
  procs: {
    rolls: number;
    blocks: number;
    reflects: number;
    reflectHits: number;
    windowOpen: boolean;
  } | null;
  pools: { name: string; active: number; total: number }[];
}

export const unionState = (page: Page): Promise<UnionState> =>
  page.evaluate(() => window.__test!.state() as unknown as UnionState);

/** Steps one frame at a time until `done` holds (at most `maxFrames`); fails if it never does. */
export async function stepUntilState(
  page: Page,
  done: (state: UnionState) => boolean,
  maxFrames = 600,
): Promise<UnionState> {
  for (let frame = 0; frame < maxFrames; frame++) {
    await step(page, FRAME_MS);
    const state = await unionState(page);
    if (done(state)) return state;
  }
  throw new Error(`condition not reached within ${maxFrames} frames`);
}

/**
 * Steps in 250 ms chunks until the player's HP is at most `hp`, then returns that state; the fast
 * way to wear the player down before a frame-by-frame phase (stepUntilState sends one round trip
 * per frame). Safe only while one chunk cannot kill: the player's hit window (500 ms or more) lets
 * at most one contact hit land per chunk, so with `hp` above the biggest hit the player is still
 * alive on return. Throws after `maxMs` of run time.
 */
export async function stepUntilHpAtMost(
  page: Page,
  hp: number,
  maxMs = 60_000,
): Promise<UnionState> {
  const chunkMs = 250;
  for (let steppedMs = 0; steppedMs < maxMs; steppedMs += chunkMs) {
    const state = await unionState(page);
    if (state.player!.hp <= hp) return state;
    await step(page, chunkMs);
  }
  throw new Error(`player HP not at most ${hp} within ${maxMs} ms`);
}

/** Steps (in one call) to `targetMs` of run time, never backwards. */
export async function stepToMs(page: Page, targetMs: number): Promise<UnionState> {
  const now = (await unionState(page)).elapsedMs;
  if (targetMs > now) await step(page, targetMs - now);
  return unionState(page);
}

/** `procs.rolls`, `procs.blocks`, `procs.reflects`, `procs.reflectHits` (0 when absent). */
export const procCount = (
  state: UnionState,
  key: 'rolls' | 'blocks' | 'reflects' | 'reflectHits',
): number => state.procs?.[key] ?? 0;

/** True while Death Bound's reflect window is open (`procs.windowOpen`). */
export const reflectWindowOpen = (state: UnionState): boolean => state.procs?.windowOpen === true;

/** Block bursts fired so far (`state().nova.blockBursts`). */
export const blockBurstsOf = (state: UnionState): number => state.nova?.blockBursts ?? 0;

/** Opens the Knight run (quiet, seed 1); invincible unless `mortal`. `sep` adds `&sep=`. */
export async function openKnight(
  page: Page,
  options: { mortal?: boolean; sep?: 'none' | 'arcade' } = {},
): Promise<void> {
  const sep = options.sep === undefined ? '' : `&sep=${options.sep}`;
  await page.goto(`/?test=1&seed=1&class=knight${sep}`);
  await page.waitForFunction(() => window.__test?.ready === true);
  await setNeutralStats(page); // slice 43: pre-slice Knight numbers
  await page.evaluate(() =>
    (window.__test as unknown as { setSpawning(on: boolean): void }).setSpawning(false),
  );
  await setPickup(page, false);
  await setInvincible(page, options.mortal !== true);
}

/** Takes each entry five times (Lv 5); the pool is restored. */
export async function takeToLevel5(page: Page, ids: readonly string[]): Promise<void> {
  for (const id of ids) await takeUpgradeTimes(page, id, 5);
  await setUpgradePool(page, null);
  await step(page, 100);
}

/** Gains the next level and steps so the overlay opens; returns the state with the open level-up. */
export async function openNextLevelUp(page: Page): Promise<UnionState> {
  const progress = await page.evaluate(
    () => window.__test!.state() as unknown as { xp: number; xpToNext: number },
  );
  await grantXp(page, progress.xpToNext - progress.xp);
  await step(page, 100);
  const state = await unionState(page);
  expect(state.levelUp, 'level-up open').not.toBeNull();
  return state;
}

/** Opens the level-up, expects `id` as the 4th card, takes it and steps one frame. */
export async function pickEvolution(page: Page, id: string): Promise<void> {
  const open = await openNextLevelUp(page);
  expect(open.levelUp!.evolution).toBe(id);
  await pickUpgrade(page, 3);
  await step(page, FRAME_MS);
}

/**
 * The Knight with every entry of `ids` at Lv 5 (Bash off), then the evolutions in `picks` taken in
 * order. `before` runs between the levelling and the first pick (spawn enemies for a start pulse).
 */
export async function openEvolved(
  page: Page,
  options: {
    ids: readonly string[];
    picks: readonly string[];
    mortal?: boolean;
    before?: () => Promise<void>;
  },
): Promise<void> {
  await openKnight(page);
  await setSkillOn(page, false, 'bash');
  await takeToLevel5(page, options.ids);
  if (options.before !== undefined) await options.before();
  for (const id of options.picks) await pickEvolution(page, id);
  if (options.mortal === true) await setInvincible(page, false);
}

/** Spawns one enemy per entry with `hp` (default HUGE_HP), then roots them all. */
export async function spawnRootedAt(
  page: Page,
  enemies: readonly { type: string; x: number; y: number; hp?: number }[],
): Promise<void> {
  for (const enemy of enemies) {
    const count = await spawnWithHp(
      page,
      enemy.type,
      1,
      { x: enemy.x, y: enemy.y },
      enemy.hp ?? HUGE_HP,
    );
    expect(count).toBe(1);
  }
  await rootEnemies(page);
}

/** The hp of the enemy list entry nearest to the x position `x` (rooted enemies keep their place). */
export function hpAtX(state: UnionState, x: number): number {
  const sorted = [...state.enemyList].sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x));
  return sorted[0]!.hp;
}

/** The status ids of the enemy nearest to x. */
export function statusesAtX(state: UnionState, x: number): string[] {
  let best = 0;
  state.enemyList.forEach((enemy, index) => {
    if (Math.abs(enemy.x - x) < Math.abs(state.enemyList[best]!.x - x)) best = index;
  });
  return state.statuses.list[best] ?? [];
}
