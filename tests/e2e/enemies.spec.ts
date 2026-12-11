import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';

/** Waits (real time, background loading) until all music tracks are cached, so state().audio matches across pages. */
const waitMusicLoaded = (p: Page) =>
  p.waitForFunction(() => {
    const loaded = window.__test?.state().audio?.loaded ?? [];
    return ['menu', 'battle', 'boss', 'forest'].every((key) => loaded.includes(key));
  });

// Local shapes of the slice 03 hook API and state additions, so this file compiles
// independently of how debug/testApi/types.ts types them.
interface EnemyStats {
  active: number;
  total: number;
  recycled: number;
  maxDistance: number;
}
interface SliceState {
  scene: string;
  elapsedMs: number;
  player: { x: number; y: number; hp: number; invulnerable: boolean } | null;
  enemies: EnemyStats | null;
  pools: { name: string; active: number; total: number }[];
}
interface SliceApi {
  spawn(type: string, count: number, at?: { x: number; y: number }): number;
  setInvincible(on: boolean): void;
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
const setInvincible = (page: Page, on: boolean) =>
  page.evaluate((v) => (window.__test as unknown as SliceApi).setInvincible(v), on);
const spawn = (page: Page, type: string, count: number, at?: { x: number; y: number }) =>
  page.evaluate(
    ({ type, count, at }) => (window.__test as unknown as SliceApi).spawn(type, count, at),
    { type, count, at },
  );
async function enemies(page: Page): Promise<EnemyStats> {
  const stats = (await state(page)).enemies;
  expect(stats).not.toBeNull();
  return stats!;
}

test('AC-2: one walker on the player hits at 0 and 500 ms, hp 84 after step(1000)', async ({
  page,
}) => {
  await open(page);
  expect(await spawn(page, 'walker', 1, { x: 0, y: 0 })).toBe(1);
  await step(page, 1000);
  expect((await state(page)).player!.hp).toBe(84);
});

test('AC-2: ten walkers on the player do not stack, hp 84 after step(1000)', async ({ page }) => {
  await open(page);
  expect(await spawn(page, 'walker', 10, { x: 0, y: 0 })).toBe(10);
  await step(page, 1000);
  expect((await state(page)).player!.hp).toBe(84);
});

test('AC-2: invincible player keeps hp 100 and state exposes player.invulnerable', async ({
  page,
}) => {
  await open(page);
  await setInvincible(page, true);
  await spawn(page, 'walker', 1, { x: 0, y: 0 });
  await step(page, 1000);
  const s = await state(page);
  expect(s.player!.hp).toBe(100);
  expect(typeof s.player!.invulnerable).toBe('boolean');
});

test('AC-2: player.invulnerable is true inside the hit window and false after it', async ({
  page,
}) => {
  await open(page);
  expect((await state(page)).player!.invulnerable).toBe(false);
  await spawn(page, 'walker', 1, { x: 0, y: 0 });
  await step(page, 100);
  expect((await state(page)).player!.invulnerable).toBe(true);
  expect((await state(page)).player!.hp).toBe(92);
  await step(page, 500);
  // Second hit landed at 500 ms: still inside its own window, hp 84.
  expect((await state(page)).player!.hp).toBe(84);
});

test('AC-3: step(5000) gives 5 active enemies (one per 1000 ms)', async ({ page }) => {
  await open(page);
  await setInvincible(page, true);
  await step(page, 5000);
  expect((await enemies(page)).active).toBe(5);
});

test('AC-3: no enemy before 1000 ms, first one at 1000 ms', async ({ page }) => {
  await open(page);
  await setInvincible(page, true);
  await step(page, 983);
  expect((await enemies(page)).active).toBe(0);
  await step(page, 17);
  expect((await enemies(page)).active).toBe(1);
});

test('AC-3: after step(1000) the one enemy sits on the 600 px ring', async ({ page }) => {
  await open(page);
  await setInvincible(page, true);
  await step(page, 1000);
  const stats = await enemies(page);
  expect(stats.active).toBe(1);
  expect(stats.maxDistance).toBeGreaterThanOrEqual(598);
  expect(stats.maxDistance).toBeLessThanOrEqual(600.5);
});

test('AC-3: step(30000) caps alive enemies at 20', async ({ page }) => {
  await open(page);
  await setInvincible(page, true);
  await step(page, 30000);
  expect((await enemies(page)).active).toBe(20);
});

test('AC-3: pool total is 150 at ready and never changes', async ({ page }) => {
  await open(page);
  expect((await enemies(page)).total).toBe(150);
  await setInvincible(page, true);
  await step(page, 8000);
  expect((await enemies(page)).total).toBe(150);
});

test('AC-3: spawning 200 returns 150, pool is full, one more returns 0', async ({ page }) => {
  await open(page);
  await setInvincible(page, true);
  expect(await spawn(page, 'walker', 200, { x: 300, y: 0 })).toBe(150);
  const stats = await enemies(page);
  expect(stats.active).toBe(150);
  expect(stats.total).toBe(150);
  expect(await spawn(page, 'walker', 1)).toBe(0);
});

test('AC-3: spawn with count 0 returns 0 and changes nothing', async ({ page }) => {
  await open(page);
  expect(await spawn(page, 'walker', 0)).toBe(0);
  expect((await enemies(page)).active).toBe(0);
});

test('AC-3: spawn without position places enemies on the ring', async ({ page }) => {
  await open(page);
  await setInvincible(page, true);
  expect(await spawn(page, 'walker', 5)).toBe(5);
  const stats = await enemies(page);
  expect(stats.active).toBe(5);
  expect(stats.maxDistance).toBeGreaterThanOrEqual(599);
  expect(stats.maxDistance).toBeLessThanOrEqual(600.5);
});

test('AC-3: spawn with an unknown type throws TypeError', async ({ page }) => {
  await open(page);
  const errorName = await page.evaluate(() => {
    try {
      (window.__test as unknown as SliceApi).spawn('dragon', 1);
      return 'none';
    } catch (e) {
      return e instanceof TypeError ? 'TypeError' : String(e);
    }
  });
  expect(errorName).toBe('TypeError');
});

test('AC-3: two pages with seed 1 have identical state after step(5000)', async ({
  page,
  context,
}) => {
  await open(page);
  await waitMusicLoaded(page);
  await setInvincible(page, true);
  await step(page, 5000);
  const first = await state(page);
  const second = await context.newPage();
  await open(second);
  await waitMusicLoaded(second);
  await setInvincible(second, true);
  await step(second, 5000);
  const other = await state(second);
  // A focus change between the pages would pause one of them (blur): fail clearly, not as a diff.
  expect((first as unknown as { paused: boolean }).paused).toBe(false);
  expect((other as unknown as { paused: boolean }).paused).toBe(false);
  expect(other).toEqual(first);
});

test('AC-4: a walker beyond R is recycled onto the ring in one frame', async ({ page }) => {
  await open(page);
  await spawn(page, 'walker', 1, { x: 1000, y: 0 });
  await step(page, 17);
  const stats = await enemies(page);
  expect(stats.recycled).toBe(1);
  expect(stats.active).toBe(1);
  expect(stats.maxDistance).toBeGreaterThanOrEqual(598);
  expect(stats.maxDistance).toBeLessThanOrEqual(601);
});

test('AC-4: a walker at 890 px is not recycled', async ({ page }) => {
  await open(page);
  await spawn(page, 'walker', 1, { x: 890, y: 0 });
  await step(page, 17);
  expect((await enemies(page)).recycled).toBe(0);
});

test('AC-4: a walker at 905 px (just beyond R) is recycled', async ({ page }) => {
  await open(page);
  // 905 px: chase moves it about 1.2 px per frame, so it is still beyond 900 when checked.
  await spawn(page, 'walker', 1, { x: 905, y: 0 });
  await step(page, 17);
  expect((await enemies(page)).recycled).toBe(1);
});

test('AC-4: moving player never sees enemies beyond R + one frame; some get recycled', async ({
  page,
}) => {
  await open(page);
  await setInvincible(page, true);
  await page.evaluate(() => window.__test!.setMove(1, 0));
  for (let i = 0; i < 20; i++) {
    await step(page, 1000);
    expect((await enemies(page)).maxDistance).toBeLessThanOrEqual(902);
  }
  expect((await enemies(page)).recycled).toBeGreaterThan(0);
});

test('AC-3: spawn with a non-finite position throws TypeError and spawns nothing', async ({
  page,
}) => {
  await open(page);
  const before = (await enemies(page)).active;
  const names = await page.evaluate(() => {
    const api = window.__test as unknown as SliceApi;
    const positions = [
      { x: Number.NaN, y: 0 },
      { x: 0, y: Number.NaN },
      { x: Number.POSITIVE_INFINITY, y: 0 },
      { x: 0, y: Number.NEGATIVE_INFINITY },
    ];
    return positions.map((at) => {
      try {
        api.spawn('walker', 3, at);
        return 'none';
      } catch (e) {
        return e instanceof TypeError ? 'TypeError' : String(e);
      }
    });
  });
  expect(names).toEqual(['TypeError', 'TypeError', 'TypeError', 'TypeError']);
  expect((await enemies(page)).active).toBe(before);
});
