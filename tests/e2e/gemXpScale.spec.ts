import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { totalXpToReach } from '../../src/progression/rules/xpCurve';
import { dropGem, setMove, setPickup, setSkills, step } from './helpers/runHooks';
import { openWave, setSpawning, setStage, state } from './helpers/waves';

// Slice 15b (docs/slices/15b-xp-curve-gem-values.md) AC-2: a regular enemy's gem is worth
// enemy.xp x the stage's gemXpScale (stage 1 = 1, stage 2 placeholder = 3). Pickup is off so the gem
// stays on the ground and state().gems.xpTotal reads its value.

const GEM_CAP = 200;

/** Quiet run with Fire Bolt on (it kills the 1-HP enemy), pickup and spawner off, player idle at (0, 0). */
async function quietStage(page: Page, stage: number): Promise<void> {
  await openWave(page);
  if (stage !== 1) await setStage(page, stage);
  await setSpawning(page, false);
  await setPickup(page, false);
  await setSkills(page, true);
  await setMove(page, 0, 0);
}

/** Spawns one 1-HP enemy near the player and steps until it is dead (bounded, deterministic). */
async function killOne(page: Page, type: string): Promise<void> {
  const spawned = await page.evaluate(
    (enemyType) =>
      (
        window.__test as unknown as {
          spawn(t: string, c: number, a: { x: number; y: number }, o: { hp: number }): number;
        }
      ).spawn(enemyType, 1, { x: 80, y: 0 }, { hp: 1 }),
    type,
  );
  expect(spawned).toBe(1);
  for (let i = 0; i < 40 && (await state(page)).kills < 1; i++) await step(page, 100);
  expect((await state(page)).kills).toBe(1);
}

async function gemXpTotal(page: Page): Promise<number> {
  const gems = ((await state(page)) as unknown as { gems: { xpTotal: number } | null }).gems;
  expect(gems).not.toBeNull();
  return gems!.xpTotal;
}

test('AC-2: stage 1 Tarou (xp 1) drops a gem worth 1', async ({ page }) => {
  await quietStage(page, 1);
  await killOne(page, 'tarou');
  expect(await gemXpTotal(page)).toBe(1);
});

test('AC-2: stage 1 Thief Bug Male (brute, xp 4) drops a gem worth 4', async ({ page }) => {
  await quietStage(page, 1);
  await killOne(page, 'thiefBugMale');
  expect(await gemXpTotal(page)).toBe(4);
});

test('AC-2: stage 2 walker drops a gem worth 3', async ({ page }) => {
  await quietStage(page, 2);
  await killOne(page, 'walker');
  expect(await gemXpTotal(page)).toBe(3);
});

test('AC-2: stage 2 brute drops a gem worth 12', async ({ page }) => {
  await quietStage(page, 2);
  await killOne(page, 'brute');
  expect(await gemXpTotal(page)).toBe(12);
});

test('AC-2: stage 2 swarmer (xp 1) drops a gem worth 3', async ({ page }) => {
  await quietStage(page, 2);
  await killOne(page, 'swarmer');
  expect(await gemXpTotal(page)).toBe(3);
});

test('AC-2: a gem merged into the oldest gem at the cap adds its scaled value', async ({
  page,
}) => {
  await quietStage(page, 2);
  for (let i = 0; i < GEM_CAP; i++) await dropGem(page, 300 + (i % 20) * 5, 300, 1);
  const before = await state(page);
  expect(before.gems!.active).toBe(GEM_CAP);
  expect(before.gems!.xpTotal).toBe(GEM_CAP);
  await killOne(page, 'walker');
  const after = await state(page);
  expect(after.gems!.active).toBe(GEM_CAP);
  expect(after.gems!.xpTotal).toBe(GEM_CAP + 3);
});

test('AC-2: the boss drops no gem on stage 2', async ({ page }) => {
  await quietStage(page, 2);
  const spawned = await page.evaluate(() =>
    (
      window.__test as unknown as {
        spawn(t: string, c: number, a: { x: number; y: number }, o: { hp: number }): number;
      }
    ).spawn('boss', 1, { x: 80, y: 0 }, { hp: 1 }),
  );
  expect(spawned).toBe(1);
  for (let i = 0; i < 40 && (await state(page)).boss?.alive !== false; i++) await step(page, 100);
  expect((await state(page)).boss!.alive).toBe(false);
  expect(await gemXpTotal(page)).toBe(0);
});

test('AC-2: gems dropped in stage 1 keep their stage 1 value when credited by the field clear', async ({
  page,
}) => {
  await quietStage(page, 1);
  await killOne(page, 'thiefBugMale'); // gem worth 4 on the ground, pickup off
  expect(await gemXpTotal(page)).toBe(4);
  const before = await state(page);
  const bossSpawned = await page.evaluate(() =>
    (
      window.__test as unknown as {
        spawn(t: string, c: number, a: { x: number; y: number }, o: { hp: number }): number;
      }
    ).spawn('boss', 1, { x: 80, y: 0 }, { hp: 1 }),
  );
  expect(bossSpawned).toBe(1);
  for (let i = 0; i < 40 && (await state(page)).boss?.alive !== false; i++) await step(page, 100);
  expect((await state(page)).boss!.alive).toBe(false);
  // The clear credits the stage 1 gem at face value (4), whatever stage 2's scale is.
  const after = await state(page);
  const gained =
    totalXpToReach(after.level) + after.xp - (totalXpToReach(before.level) + before.xp);
  expect(gained).toBe(4);
});
