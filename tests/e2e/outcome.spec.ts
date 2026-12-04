import { expect, test } from '@playwright/test';
import { collectErrors, setInvincible, spawn, step } from './helpers/runHooks';
import { openWave, quietRun, state } from './helpers/waves';

// Slice 06 AC-5 (slice 15: no time-up, enrage at 300000; death loses) and AC-6 (restart resets schedule and boss).

test('AC-5: no end at exactly 300000 ms with the boss still alive: the stage is enraged (no timeUp)', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await openWave(page);
  await quietRun(page);

  await step(page, 299000);
  let s = await state(page);
  expect(s.gameOver).toBeNull();
  expect(s.boss!.alive).toBe(true);
  expect(s.scene).toBe('Game');
  expect(s.stage.enraged).toBe(false);

  await step(page, 1000);
  s = await state(page);
  expect(s.elapsedMs).toBe(300000);
  expect(s.gameOver).toBeNull();
  expect(s.scene).toBe('Game');
  expect(s.stage.enraged).toBe(true);

  await step(page, 10000);
  s = await state(page);
  expect(s.elapsedMs).toBe(310000);
  expect(s.scene).toBe('Game');
  expect(s.gameOver).toBeNull();
});

test('AC-5: one frame before 300000 ms the run is still going and not enraged', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await openWave(page);
  await quietRun(page);
  await step(page, 299983);
  const s = await state(page);
  expect(s.elapsedMs).toBeLessThan(300000);
  expect(s.gameOver).toBeNull();
  expect(s.stage.enraged).toBe(false);
});

test('AC-5: hooks throw after the run ended (death)', async ({ page }) => {
  await openWave(page);
  await quietRun(page);
  await setInvincible(page, false);
  expect(await spawn(page, 'brute', 1, { x: 0, y: 0 })).toBe(1);
  for (let i = 0; i < 30 && (await state(page)).scene !== 'GameOver'; i++) await step(page, 1000);
  expect((await state(page)).gameOver!.outcome).toBe('died');
  const threw = await page.evaluate(() => {
    try {
      (window.__test as unknown as { spawn(t: string, n: number): number }).spawn('walker', 1);
      return false;
    } catch {
      return true;
    }
  });
  expect(threw).toBe(true);
});

test('AC-5: death still loses with outcome died', async ({ page }) => {
  await openWave(page);
  await quietRun(page);
  await setInvincible(page, false);
  expect(await spawn(page, 'brute', 1, { x: 0, y: 0 })).toBe(1);
  for (let i = 0; i < 30 && (await state(page)).scene !== 'GameOver'; i++) await step(page, 1000);
  const s = await state(page);
  expect(s.scene).toBe('GameOver');
  expect(s.gameOver!.outcome).toBe('died');
  expect(s.player!.hp).toBe(0);
});

test('AC-6: restart after death at 300000 ms resets the schedule, the stage and the boss, which spawns again at 4:00', async ({
  page,
}) => {
  test.setTimeout(600_000);
  const errors = collectErrors(page);
  await openWave(page);
  await quietRun(page);
  await step(page, 300000);
  expect((await state(page)).stage.enraged).toBe(true);
  await setInvincible(page, false);
  for (let i = 0; i < 60 && (await state(page)).scene !== 'GameOver'; i++) await step(page, 1000);
  expect((await state(page)).gameOver!.outcome).toBe('died');

  await page.keyboard.press('Enter');
  await step(page, 100);
  let s = await state(page);
  expect(s.scene).toBe('Game');
  expect(s.gameOver).toBeNull();
  expect(s.boss).toMatchObject({ alive: false, spawns: 0 });
  expect(s.stage).toMatchObject({ index: 1, enraged: false, transition: null });
  expect(s.stage.stageMs).toBeLessThanOrEqual(100);
  expect(s.enemies!.active).toBe(0);
  expect(s.enemyTypes).toEqual({ walker: 0, swarmer: 0, brute: 0 });
  expect(s.pools.filter((pool) => pool.name === 'enemies')).toEqual([
    { name: 'enemies', active: 0, total: 150 },
  ]);

  await setInvincible(page, true);
  await step(page, 240000);
  s = await state(page);
  expect(s.stage.stageMs).toBeGreaterThanOrEqual(240000);
  expect(s.boss!.spawns).toBe(1);
  expect(s.boss!.alive).toBe(true);
  expect(errors).toEqual([]);
});

test('AC-6: restart after death also resets the boss counters and the wave row', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await openWave(page);
  await quietRun(page);
  await setInvincible(page, false);
  await spawn(page, 'brute', 1, { x: 0, y: 0 });
  for (let i = 0; i < 30 && (await state(page)).scene !== 'GameOver'; i++) await step(page, 1000);
  expect((await state(page)).gameOver!.outcome).toBe('died');

  await page.keyboard.press('Enter');
  await step(page, 100);
  const s = await state(page);
  expect(s.gameOver).toBeNull();
  expect(s.boss).toMatchObject({ alive: false, spawns: 0, recycled: 0 });
  expect(s.enemies!.active).toBe(0);
  expect(errors).toEqual([]);
});
