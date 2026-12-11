import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';

interface SliceState {
  scene: string;
  elapsedMs: number;
  player: { x: number; y: number; hp: number } | null;
  enemies: { active: number; total: number; recycled: number; maxDistance: number } | null;
  pools: { name: string; active: number; total: number }[];
  gameOver: { timeMs: number; kills: number; level: number } | null;
}
interface SliceApi {
  spawn(type: string, count: number, at?: { x: number; y: number }): number;
}

async function open(page: Page): Promise<void> {
  await page.goto('/?test=1&seed=1');
  await page.waitForFunction(() => window.__test?.ready === true);
  // Phase 3 (slice 04, Decision 8): the auto-firing Bolt would kill the enemies these tests rely on.
  await page.evaluate(() =>
    (window.__test as unknown as { setSkills(on: boolean): void }).setSkills(false),
  );
}
const step = (page: Page, ms: number) => page.evaluate((m) => window.__test!.step(m), ms);
const state = (page: Page): Promise<SliceState> =>
  page.evaluate(() => window.__test!.state() as unknown as SliceState);
const spawnWalkerOnPlayer = (page: Page) =>
  page.evaluate(() => (window.__test as unknown as SliceApi).spawn('walker', 1, { x: 0, y: 0 }));

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

/** Idle player, one walker on top of them: dead (13th hit at 6000 ms) after step(7000). */
async function dieOnce(page: Page): Promise<void> {
  expect(await spawnWalkerOnPlayer(page)).toBe(1);
  await step(page, 7000);
  expect((await state(page)).scene).toBe('GameOver');
}

async function expectBaselineRun(page: Page): Promise<void> {
  const s = await state(page);
  expect(s.scene).toBe('Game');
  expect(s.gameOver).toBeNull();
  expect(s.player!.x).toBe(0);
  expect(s.player!.y).toBe(0);
  expect(s.player!.hp).toBe(100);
  expect(s.enemies).toEqual({ active: 0, total: 150, recycled: 0, maxDistance: 0 });
  const enemyPools = s.pools.filter((pool) => pool.name === 'enemies');
  expect(enemyPools).toEqual([{ name: 'enemies', active: 0, total: 150 }]);
}

async function expectContactDamageWorks(page: Page): Promise<void> {
  expect(await spawnWalkerOnPlayer(page)).toBe(1);
  await step(page, 1000);
  expect((await state(page)).player!.hp).toBe(84);
}

test('AC-5: lethal contact sets hp 0, scene GameOver and the run summary', async ({ page }) => {
  await open(page);
  await spawnWalkerOnPlayer(page);
  await step(page, 7000);
  const s = await state(page);
  expect(s.player!.hp).toBe(0);
  expect(s.scene).toBe('GameOver');
  expect(s.gameOver).not.toBeNull();
  expect(s.gameOver!.kills).toBe(0);
  expect(s.gameOver!.level).toBe(1);
  expect(s.gameOver!.timeMs).toBeGreaterThanOrEqual(6000);
  expect(s.gameOver!.timeMs).toBeLessThanOrEqual(6017);
  expect(s.gameOver!.timeMs).toBe(s.elapsedMs);
});

test('AC-5: still alive and in Game just before the 13th hit', async ({ page }) => {
  await open(page);
  await spawnWalkerOnPlayer(page);
  await step(page, 5500);
  const s = await state(page);
  expect(s.scene).toBe('Game');
  expect(s.gameOver).toBeNull();
  expect(s.player!.hp).toBeGreaterThan(0);
});

test('AC-5: after GameOver the run is frozen', async ({ page }) => {
  await open(page);
  await spawnWalkerOnPlayer(page);
  await step(page, 7000);
  const before = await state(page);
  await step(page, 1000);
  const after = await state(page);
  expect(after.elapsedMs).toBe(before.elapsedMs);
  expect(after.player!.hp).toBe(before.player!.hp);
  expect(after.enemies).toEqual(before.enemies);
  expect(after.gameOver).toEqual(before.gameOver);
  expect(after.scene).toBe('GameOver');
});

test('AC-5: spawn throws once the run has ended', async ({ page }) => {
  await open(page);
  await spawnWalkerOnPlayer(page);
  await step(page, 7000);
  const threw = await page.evaluate(() => {
    try {
      (window.__test as unknown as SliceApi).spawn('walker', 1);
      return false;
    } catch {
      return true;
    }
  });
  expect(threw).toBe(true);
});

test('AC-6: Enter restarts to a clean baseline run and damage still works', async ({ page }) => {
  const errors = collectErrors(page);
  await open(page);
  await dieOnce(page);
  await page.keyboard.press('Enter');
  await step(page, 100);
  await expectBaselineRun(page);
  await expectContactDamageWorks(page);
  expect(errors).toEqual([]);
});

test('AC-6: die and restart twice on one page, second restart by mouse click', async ({ page }) => {
  const errors = collectErrors(page);
  await open(page);

  await dieOnce(page);
  await page.keyboard.press('Enter');
  await step(page, 100);
  await expectBaselineRun(page);

  await dieOnce(page);
  const box = await page.locator('#game canvas').boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await step(page, 100);
  await expectBaselineRun(page);
  await expectContactDamageWorks(page);

  expect(errors).toEqual([]);
});

test('AC-6: a restart resets the run clock', async ({ page }) => {
  await open(page);
  await dieOnce(page);
  await page.keyboard.press('Enter');
  await step(page, 100);
  const s = await state(page);
  expect(s.elapsedMs).toBeLessThanOrEqual(100);
  expect(s.elapsedMs).toBeGreaterThan(0);
});

test('AC-6: Enter then Space in quick succession restarts once (double key guard)', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await open(page);
  await dieOnce(page);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await step(page, 100);
  await expectBaselineRun(page);
  expect(errors).toEqual([]);
});
