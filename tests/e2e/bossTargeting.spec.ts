import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { setPickup, spawn, step } from './helpers/runHooks';
import { enemiesOfType, loadoutState, takeUpgrade } from './helpers/loadout';
import { bossOf, openWave, setSpawning, state } from './helpers/waves';

// Slice 09 AC-2: the first bolt of a shot aims at the boss when it is alive and in range.
// Setup: spawning off, invincible, only Bolt owned, gem pickup off (kills must not open a level-up).

async function openQuiet(page: Page): Promise<void> {
  await openWave(page);
  await setSpawning(page, false);
  await setPickup(page, false);
}

test('AC-2: with a boss in range and a nearer walker, the single bolt hits the boss first', async ({
  page,
}) => {
  await openQuiet(page);
  expect(await spawn(page, 'boss', 1, { x: 300, y: 0 })).toBe(1);
  expect(await spawn(page, 'walker', 1, { x: 0, y: 150 })).toBe(1);
  await step(page, 1000);
  expect((await bossOf(page)).hp).toBe(790);
  const walkers = await enemiesOfType(page, 'walker');
  expect(walkers).toHaveLength(1);
  expect(walkers[0]!.hp).toBe(10);
});

test('AC-2: a boss beyond bolt range is ignored; the walker dies first and the boss is untouched', async ({
  page,
}) => {
  await openQuiet(page);
  expect(await spawn(page, 'boss', 1, { x: 500, y: 0 })).toBe(1);
  expect(await spawn(page, 'walker', 1, { x: 0, y: 150 })).toBe(1);
  await step(page, 600);
  const s = await state(page);
  expect(s.kills).toBe(1);
  expect(s.boss!.hp).toBe(800);
});

test('AC-2: Bolt L2 with only the boss in range sends both bolts at the boss', async ({ page }) => {
  await openQuiet(page);
  await takeUpgrade(page, 'fireBolt');
  await step(page, 100);
  expect((await loadoutState(page)).skills[0]).toMatchObject({
    id: 'fireBolt',
    level: 2,
    count: 2,
  });
  expect(await spawn(page, 'boss', 1, { x: 300, y: 0 })).toBe(1);
  await step(page, 1000);
  expect((await bossOf(page)).hp).toBe(780);
});

test('AC-2: Bolt L2 with a boss and a nearer walker: one bolt each, the walker dies', async ({
  page,
}) => {
  await openQuiet(page);
  await takeUpgrade(page, 'fireBolt');
  await step(page, 100);
  expect(await spawn(page, 'boss', 1, { x: 300, y: 0 })).toBe(1);
  expect(await spawn(page, 'walker', 1, { x: 0, y: 150 })).toBe(1);
  await step(page, 1000);
  const s = await state(page);
  expect(s.boss!.hp).toBe(790);
  expect(s.kills).toBe(1);
  expect(await enemiesOfType(page, 'walker')).toHaveLength(0);
});

test('AC-7: a boss-seeking bolt passes through a walker in its path and hits only the boss', async ({
  page,
}) => {
  await openQuiet(page);
  expect(await spawn(page, 'boss', 1, { x: 300, y: 0 })).toBe(1);
  expect(await spawn(page, 'walker', 1, { x: 150, y: 0 })).toBe(1);
  await step(page, 1000);
  const s = await state(page);
  expect(s.boss!.hp).toBe(790);
  expect(s.kills).toBe(0);
  const walkers = await enemiesOfType(page, 'walker');
  expect(walkers).toHaveLength(1);
  expect(walkers[0]!.hp).toBe(10);
});

test('AC-7: control, a regular bolt is stopped by the first walker in its path', async ({
  page,
}) => {
  await openQuiet(page);
  expect(await spawn(page, 'walker', 1, { x: 150, y: 0 })).toBe(1);
  expect(await spawn(page, 'walker', 1, { x: 300, y: 0 })).toBe(1);
  // Bolt L1 fires every 800 ms, so only the first shot lands within 600 ms.
  await step(page, 600);
  const s = await state(page);
  expect(s.kills).toBe(1);
  const walkers = await enemiesOfType(page, 'walker');
  expect(walkers).toHaveLength(1);
  expect(walkers[0]!.hp).toBe(10);
});
