import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';

/** Waits (real time, background loading) until all music tracks are cached, so state().audio matches across pages. */
const waitMusicLoaded = (p: Page) =>
  p.waitForFunction(() => {
    const loaded = window.__test?.state().audio?.loaded ?? [];
    return ['menu', 'battle', 'boss', 'forest'].every((key) => loaded.includes(key));
  });

// Local shapes of the slice 04 hook API and state additions (see docs/slices/04-skills.md).
interface SliceState {
  scene: string;
  elapsedMs: number;
  kills?: number;
  player: { x: number; y: number; hp: number } | null;
  enemies: { active: number; total: number; recycled: number; maxDistance: number } | null;
  projectiles: { active: number; total: number } | null;
  pools: { name: string; active: number; total: number }[];
  gameOver: { timeMs: number; kills: number; level: number } | null;
}
interface SliceApi {
  spawn(type: string, count: number, at?: { x: number; y: number }): number;
  setInvincible(on: boolean): void;
  setSpawning(on: boolean): void;
  setPickup(on: boolean): void;
}

/** Opens the game; skills stay on, invincible and spawning off unless `quiet` is false. */
async function open(page: Page, query = '?test=1&seed=1', quiet = true): Promise<void> {
  await page.goto('/' + query);
  await page.waitForFunction(() => window.__test?.ready === true);
  // Slice 05: kills drop gems; collecting 5 XP would open a level-up and pause the run mid-test.
  await page.evaluate(() => (window.__test as unknown as SliceApi).setPickup(false));
  if (quiet) {
    await page.evaluate(() => {
      const api = window.__test as unknown as SliceApi;
      api.setInvincible(true);
      api.setSpawning(false);
    });
  }
}
const step = (page: Page, ms: number) => page.evaluate((m) => window.__test!.step(m), ms);
const state = (page: Page): Promise<SliceState> =>
  page.evaluate(() => window.__test!.state() as unknown as SliceState);
const spawn = (page: Page, type: string, count: number, at?: { x: number; y: number }) =>
  page.evaluate(
    ({ type, count, at }) => (window.__test as unknown as SliceApi).spawn(type, count, at),
    { type, count, at },
  );
const setInvincible = (page: Page, on: boolean) =>
  page.evaluate((v) => (window.__test as unknown as SliceApi).setInvincible(v), on);

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

/** Kill count as exposed on state(); the spec reads it as `kills` (see ambiguity notes). */
async function kills(page: Page): Promise<number> {
  const s = await state(page);
  expect(s.kills).toBeDefined();
  return s.kills!;
}
async function activeEnemies(page: Page): Promise<number> {
  return (await state(page)).enemies!.active;
}
async function activeProjectiles(page: Page): Promise<number> {
  const stats = (await state(page)).projectiles;
  expect(stats).not.toBeNull();
  return stats!.active;
}

test('AC-2: a walker in range gets a bolt on the first frame', async ({ page }) => {
  await open(page);
  expect(await spawn(page, 'walker', 1, { x: 200, y: 0 })).toBe(1);
  await step(page, 17);
  expect(await activeProjectiles(page)).toBe(1);
});

test('AC-2: the bolt kills the walker within 1000 ms and is released', async ({ page }) => {
  await open(page);
  await spawn(page, 'walker', 1, { x: 200, y: 0 });
  await step(page, 17);
  await step(page, 983);
  expect(await kills(page)).toBe(1);
  expect(await activeEnemies(page)).toBe(0);
  expect(await activeProjectiles(page)).toBe(0);
});

test('AC-2: no enemy in range means no bolt and no kill until it walks in', async ({ page }) => {
  await open(page);
  await spawn(page, 'walker', 1, { x: 500, y: 0 });
  await step(page, 1000);
  expect(await activeProjectiles(page)).toBe(0);
  expect(await kills(page)).toBe(0);
  await step(page, 2000);
  expect(await kills(page)).toBe(1);
});

test('AC-2: without any enemy no bolt is ever fired', async ({ page }) => {
  await open(page);
  await step(page, 2000);
  expect(await activeProjectiles(page)).toBe(0);
  expect(await kills(page)).toBe(0);
});

test('AC-2: the skill stays ready and fires on the frame an enemy enters range', async ({
  page,
}) => {
  await open(page);
  await spawn(page, 'walker', 1, { x: 450, y: 0 });
  await step(page, 500);
  expect(await activeProjectiles(page)).toBe(0);
  // Walker (70 px/s) crosses 400 px at about 714 ms; a bolt must exist soon after.
  await step(page, 300);
  expect(await activeProjectiles(page)).toBeGreaterThanOrEqual(1);
});

test('AC-3: a brute (50 HP) survives 3000 ms of bolts and dies by 4500 ms', async ({ page }) => {
  await open(page);
  await spawn(page, 'brute', 1, { x: 300, y: 0 });
  await step(page, 3000);
  expect(await kills(page)).toBe(0);
  expect(await activeEnemies(page)).toBe(1);
  await step(page, 1500);
  expect(await kills(page)).toBe(1);
  expect(await activeEnemies(page)).toBe(0);
});

test('AC-4: ten walkers around the player are all dead after 10 s', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const api = window.__test as unknown as SliceApi;
    for (let k = 0; k < 10; k++) {
      const angle = (k * 36 * Math.PI) / 180;
      api.spawn('walker', 1, { x: 250 * Math.cos(angle), y: 250 * Math.sin(angle) });
    }
  });
  expect(await activeEnemies(page)).toBe(10);
  await step(page, 10000);
  expect(await activeEnemies(page)).toBe(0);
  expect(await kills(page)).toBe(10);
  expect(await activeProjectiles(page)).toBe(0);
});

test('AC-4: two pages with seed 1 have identical state after step(5000)', async ({
  page,
  context,
}) => {
  const setup = async (p: Page): Promise<void> => {
    await open(p);
    await waitMusicLoaded(p);
    await p.evaluate(() => {
      const api = window.__test as unknown as SliceApi;
      for (let k = 0; k < 10; k++) {
        const angle = (k * 36 * Math.PI) / 180;
        api.spawn('walker', 1, { x: 250 * Math.cos(angle), y: 250 * Math.sin(angle) });
      }
    });
    await step(p, 5000);
  };
  await setup(page);
  const first = await state(page);
  const second = await context.newPage();
  await setup(second);
  const other = await state(second);
  // A focus change between the pages would pause one of them (blur): fail clearly, not as a diff.
  expect((first as unknown as { paused: boolean }).paused).toBe(false);
  expect((other as unknown as { paused: boolean }).paused).toBe(false);
  expect(other).toEqual(first);
});

test('AC-5: projectile pool is 100 at ready and never grows; exactly one projectiles pool entry', async ({
  page,
}) => {
  await open(page, '?test=1&seed=1', false);
  await setInvincible(page, true);
  let s = await state(page);
  expect(s.projectiles).toEqual({ active: 0, total: 100 });
  expect(s.pools.filter((pool) => pool.name === 'projectiles')).toHaveLength(1);
  expect(s.pools.find((pool) => pool.name === 'projectiles')!.total).toBe(100);
  await spawn(page, 'walker', 30, { x: 150, y: 0 });
  await step(page, 5000);
  s = await state(page);
  expect(s.projectiles!.total).toBe(100);
  expect(s.pools.filter((pool) => pool.name === 'projectiles')).toHaveLength(1);
});

test('AC-5: bench=1 gives a projectile pool of 200', async ({ page }) => {
  await open(page, '?test=1&bench=1&seed=1', false);
  const s = await state(page);
  expect(s.projectiles!.total).toBe(200);
  expect(s.pools.filter((pool) => pool.name === 'projectiles')).toHaveLength(1);
  expect(s.pools.find((pool) => pool.name === 'projectiles')!.total).toBe(200);
});

test('AC-5: three walkers die in 3000 ms, then a brute on the player ends the run with kills 3', async ({
  page,
}) => {
  await open(page);
  await spawn(page, 'walker', 1, { x: 200, y: 0 });
  await spawn(page, 'walker', 1, { x: 0, y: 200 });
  await spawn(page, 'walker', 1, { x: -200, y: 0 });
  await step(page, 3000);
  expect(await kills(page)).toBe(3);
  await setInvincible(page, false);
  await spawn(page, 'brute', 1, { x: 0, y: 0 });
  await step(page, 4000);
  const s = await state(page);
  expect(s.scene).toBe('GameOver');
  expect(s.gameOver!.kills).toBe(3);
});

test('AC-5: restart resets kills and the projectile pool, and the skill works again', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await open(page);
  await spawn(page, 'walker', 1, { x: 200, y: 0 });
  await step(page, 1000);
  expect(await kills(page)).toBe(1);

  // Die: invincibility off, a brute on the player (bolts alone cannot kill it in time).
  await setInvincible(page, false);
  await spawn(page, 'brute', 1, { x: 0, y: 0 });
  await step(page, 4000);
  expect((await state(page)).scene).toBe('GameOver');

  await page.keyboard.press('Enter');
  await step(page, 100);
  let s = await state(page);
  expect(s.scene).toBe('Game');
  expect(s.kills).toBe(0);
  expect(s.projectiles).toEqual({ active: 0, total: 100 });
  expect(s.pools.filter((pool) => pool.name === 'projectiles')).toEqual([
    { name: 'projectiles', active: 0, total: 100 },
  ]);

  // AC-2's checks again on the restarted run (flags survive restarts; reapply to be explicit).
  await page.evaluate(() => {
    const api = window.__test as unknown as SliceApi;
    api.setInvincible(true);
    api.setSpawning(false);
  });
  await spawn(page, 'walker', 1, { x: 200, y: 0 });
  await step(page, 17);
  expect(await activeProjectiles(page)).toBe(1);
  await step(page, 983);
  s = await state(page);
  expect(s.kills).toBe(1);
  expect(s.enemies!.active).toBe(0);
  expect(s.projectiles!.active).toBe(0);
  expect(errors).toEqual([]);
});

test('AC-5: no console errors during a fight', async ({ page }) => {
  const errors = collectErrors(page);
  await open(page);
  await spawn(page, 'walker', 5, { x: 200, y: 0 });
  await step(page, 3000);
  expect(errors).toEqual([]);
});

test('AC-6: bench({ frames: 30 }) reports at least 190 projectiles in flight', async ({ page }) => {
  await open(page, '?test=1&bench=1&seed=1', false);
  const result = await page.evaluate(() =>
    (
      window.__test as unknown as {
        bench(o: { frames: number }): { frames: number; enemies: number; projectiles: number };
      }
    ).bench({ frames: 30 }),
  );
  expect(result.frames).toBe(30);
  expect(result.enemies).toBe(300);
  expect(result.projectiles).toBeGreaterThanOrEqual(190);
});
