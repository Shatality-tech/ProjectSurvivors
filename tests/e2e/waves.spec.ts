import { expect, test } from '@playwright/test';
import { setPickup, setSkills, step } from './helpers/runHooks';
import { openWave, setSpawning, state } from './helpers/waves';

// Slice 06 AC-2: the spawner follows the wave schedule (design-numbers section 4).

test('AC-2: step(29000) gives 20 walkers and no swarmers or brutes', async ({ page }) => {
  await openWave(page);
  await setSkills(page, false);
  await setPickup(page, false);
  await step(page, 29000);
  const s = await state(page);
  expect(s.enemies!.active).toBe(20);
  expect(s.enemyTypes).toEqual({ walker: 20, swarmer: 0, brute: 0 });
});

test('AC-2: the schedule grows to 35 at 41 s (swarmers appear) and 100 at 130 s (brutes appear)', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openWave(page);
  await setSkills(page, false);
  await setPickup(page, false);

  await step(page, 29000);
  expect((await state(page)).enemies!.active).toBe(20);

  await step(page, 12000); // 41 000 ms total
  let s = await state(page);
  expect(s.elapsedMs).toBe(41000);
  expect(s.enemies!.active).toBe(35);
  const mid = s.enemyTypes!;
  expect(mid.walker + mid.swarmer).toBe(35);
  expect(mid.swarmer).toBeGreaterThanOrEqual(1);
  expect(mid.brute).toBe(0);

  await step(page, 89000); // 130 000 ms total
  s = await state(page);
  expect(s.elapsedMs).toBe(130000);
  // Slice 44b: the 1:45 ring (20 walkers) is alive and outside the stream cap, so count stream enemies only.
  const list = (s as unknown as { enemyList: { fromEvent: boolean }[] }).enemyList;
  const eventCount = list.filter((e) => e.fromEvent).length;
  expect(list.length - eventCount).toBe(100);
  expect(s.enemyTypes!.brute).toBeGreaterThanOrEqual(1);
  const types = s.enemyTypes!;
  expect(types.walker + types.swarmer + types.brute - eventCount).toBe(100);
});

test('AC-2: two fresh pages with seed 1 have identical enemyTypes and count after step(41000)', async ({
  page,
  context,
}) => {
  await openWave(page);
  await setSkills(page, false);
  await setPickup(page, false);
  await step(page, 41000);
  const first = await state(page);

  const second = await context.newPage();
  await openWave(second);
  await setSkills(second, false);
  await setPickup(second, false);
  await step(second, 41000);
  const other = await state(second);

  // A focus change between the pages would pause one of them (blur): fail clearly, not as a diff.
  expect(first.paused).toBe(false);
  expect(other.paused).toBe(false);
  expect(other.enemyTypes).toEqual(first.enemyTypes);
  expect(other.enemies!.active).toBe(first.enemies!.active);
  expect(first.enemyTypes!.swarmer).toBeGreaterThanOrEqual(1);
});

test('AC-2: with setSpawning(false) no regular enemy spawns in 60 s', async ({ page }) => {
  await openWave(page);
  await setSkills(page, false);
  await setPickup(page, false);
  await setSpawning(page, false);
  await step(page, 60000);
  const s = await state(page);
  expect(s.enemies!.active).toBe(0);
  expect(s.enemyTypes).toEqual({ walker: 0, swarmer: 0, brute: 0 });
});

test('AC-2: enemyTypes counts sum to enemies.active at ready and after a hook spawn', async ({
  page,
}) => {
  await openWave(page);
  await setSkills(page, false);
  await setSpawning(page, false);
  let s = await state(page);
  expect(s.enemyTypes).toEqual({ walker: 0, swarmer: 0, brute: 0 });
  await page.evaluate(() => {
    const api = window.__test as unknown as {
      spawn(type: string, count: number, at?: { x: number; y: number }): number;
    };
    api.spawn('walker', 2, { x: 300, y: 0 });
    api.spawn('swarmer', 3, { x: 300, y: 100 });
    api.spawn('brute', 1, { x: 300, y: -100 });
  });
  s = await state(page);
  expect(s.enemyTypes).toEqual({ walker: 2, swarmer: 3, brute: 1 });
  expect(s.enemies!.active).toBe(6);
});
