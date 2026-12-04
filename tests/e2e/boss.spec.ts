import { expect, test } from '@playwright/test';
import {
  bringFireBoltToLevel5,
  collectErrors,
  setMove,
  setPickup,
  setSkills,
  spawn,
  step,
} from './helpers/runHooks';
import {
  bossDistance,
  bossOf,
  openWave,
  quietRun,
  setSpawning,
  setStage,
  state,
} from './helpers/waves';

// Slice 06 AC-3 (boss) and AC-4 (killing the boss wins).

test('AC-3: boss spawns once at 4:00 even with spawning off, 600 px from the player', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openWave(page);
  await quietRun(page);

  await step(page, 239000);
  let boss = await bossOf(page);
  expect(boss.alive).toBe(false);
  expect(boss.spawns).toBe(0);

  await step(page, 1000);
  boss = await bossOf(page);
  expect(boss.alive).toBe(true);
  expect(boss.spawns).toBe(1);
  expect(boss.hp).toBe(800);
  expect(Math.abs((await bossDistance(page)) - 600)).toBeLessThanOrEqual(2);

  await step(page, 10000);
  boss = await bossOf(page);
  expect(boss.spawns).toBe(1);
  expect(boss.alive).toBe(true);
});

test('AC-3: boss has its own slot outside the 150 regular slots (heavy 240 s run, spawning on)', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await openWave(page);
  await setSkills(page, false);
  await setPickup(page, false);
  await step(page, 240000);
  const s = await state(page);
  expect(s.enemies!.active).toBe(150);
  expect(s.enemies!.total).toBe(150);
  expect(s.boss!.alive).toBe(true);
  expect(s.boss!.spawns).toBe(1);
  // The enemies pool entry still counts only the regular slots.
  const enemyPools = s.pools.filter((pool) => pool.name === 'enemies');
  expect(enemyPools).toHaveLength(1);
  expect(enemyPools[0]!.total).toBe(150);
  expect(enemyPools[0]!.active).toBe(150);
});

test('AC-3: pools keep exactly one enemies entry of total 150 with the boss alive; a boss pool entry reports it', async ({
  page,
}) => {
  await openWave(page);
  await quietRun(page);
  let s = await state(page);
  expect(s.pools.filter((pool) => pool.name === 'enemies')).toEqual([
    { name: 'enemies', active: 0, total: 150 },
  ]);
  expect(await spawn(page, 'boss', 1, { x: 300, y: 0 })).toBe(1);
  s = await state(page);
  expect(s.enemies!.total).toBe(150);
  expect(s.enemies!.active).toBe(0);
  expect(s.pools.filter((pool) => pool.name === 'enemies')).toEqual([
    { name: 'enemies', active: 0, total: 150 },
  ]);
  expect(s.pools.filter((pool) => pool.name === 'boss')).toEqual([
    { name: 'boss', active: 1, total: 1 },
  ]);
});

test('AC-3: a regular spawn burst never takes the boss slot', async ({ page }) => {
  await openWave(page);
  await quietRun(page);
  expect(await spawn(page, 'walker', 200, { x: 300, y: 0 })).toBe(150);
  expect(await spawn(page, 'boss', 1, { x: -300, y: 0 })).toBe(1);
  const s = await state(page);
  expect(s.enemies!.active).toBe(150);
  expect(s.boss!.alive).toBe(true);
  expect(s.boss!.x).toBeLessThan(0);
});

test('AC-3: a hook-spawned boss returns 1, a second returns 0 while it lives', async ({ page }) => {
  await openWave(page);
  await quietRun(page);
  expect(await spawn(page, 'boss', 1, { x: 300, y: 0 })).toBe(1);
  expect(await spawn(page, 'boss', 1)).toBe(0);
  expect(await spawn(page, 'boss', 3, { x: 100, y: 100 })).toBe(0);
  const boss = await bossOf(page);
  expect(boss.spawns).toBe(1);
  expect(boss.alive).toBe(true);
});

test('AC-3: the boss is never recycled with fresh HP (kiting keeps the damage dealt)', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openWave(page);
  await setPickup(page, false);
  await setSpawning(page, false);
  expect(await spawn(page, 'boss', 1, { x: 300, y: 0 })).toBe(1);
  expect(await spawn(page, 'boss', 1)).toBe(0);

  // Step until the first Bolt hit lands (about 0.55 s).
  for (let i = 0; i < 40 && (await bossOf(page)).hp >= 800; i++) await step(page, 100);
  expect((await bossOf(page)).hp).toBeLessThan(800);

  // Stop firing; bolts already in flight still land, so wait until none are left.
  await setSkills(page, false);
  for (let i = 0; i < 40 && (await state(page)).projectiles!.active > 0; i++) await step(page, 100);
  expect((await state(page)).projectiles!.active).toBe(0);
  const damagedHp = (await bossOf(page)).hp;
  expect(damagedHp).toBeLessThan(800);

  // Walk away: the boss falls behind, passes R and is moved back onto the ring.
  await setMove(page, -1, 0);
  await step(page, 12000);
  const boss = await bossOf(page);
  expect(boss.alive).toBe(true);
  expect(boss.hp).toBe(damagedHp);
  expect(boss.recycled).toBeGreaterThanOrEqual(1);
  expect(await bossDistance(page)).toBeLessThanOrEqual(902);
});

test('AC-4: Bolt L5 kills the boss and wins the last stage', async ({ page }) => {
  test.setTimeout(300_000);
  await openWave(page);
  // Slice 15: a stage 1 boss kill loads stage 2; the last stage's boss kill wins.
  await setStage(page, 2);
  await setSpawning(page, false);
  await setPickup(page, false);
  await bringFireBoltToLevel5(page);

  await step(page, 240000);
  let s = await state(page);
  expect(s.boss!.alive).toBe(true);
  expect(s.gameOver).toBeNull();

  await step(page, 40000);
  s = await state(page);
  expect(s.gameOver).not.toBeNull();
  expect(s.gameOver!.outcome).toBe('won');
  expect(s.gameOver!.timeMs).toBeLessThan(300000);
  expect(s.gameOver!.kills).toBe(1);
  expect(s.boss!.alive).toBe(false);
  expect(s.gems!.active).toBe(0);

  await step(page, 100);
  expect((await state(page)).scene).toBe('GameOver');
});

test('AC-4: killing a hook-spawned boss early also wins, with no gem and one kill', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openWave(page);
  await setStage(page, 2); // slice 15: only the last stage's boss kill wins
  await setSpawning(page, false);
  await setPickup(page, false);
  await bringFireBoltToLevel5(page);
  expect(await spawn(page, 'boss', 1, { x: 200, y: 0 })).toBe(1);
  for (let i = 0; i < 100 && (await state(page)).gameOver === null; i++) await step(page, 1000);
  const s = await state(page);
  expect(s.gameOver!.outcome).toBe('won');
  expect(s.gameOver!.kills).toBe(1);
  expect(s.gems!.active).toBe(0);
  expect(s.elapsedMs).toBeLessThan(240000);
  expect(errors).toEqual([]);
});
