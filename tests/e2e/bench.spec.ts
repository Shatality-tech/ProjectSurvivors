import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';

interface BenchResult {
  frames: number;
  enemies: number;
  projectiles: number;
  gems: number;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
  separation: string;
  orbitBlades: number;
  novas: number;
  orbitHits: number;
  damageNumbers: number;
  build?: string;
  strikes?: number;
  provokeMarksMax?: number;
  callOuts?: number;
}
interface SliceState {
  overlayVisible: boolean;
  enemies: { active: number; total: number } | null;
  projectiles: { active: number; total: number } | null;
  pools: { name: string; active: number; total: number }[];
}
interface BenchApi {
  bench(options?: { frames?: number; warmup?: number; build?: 'wizard' | 'knight' }): BenchResult;
}

async function open(page: Page, query: string): Promise<void> {
  await page.goto('/' + query);
  await page.waitForFunction(() => window.__test?.ready === true);
  // Slice 43: pre-slice Knight numbers (the hook is ignored for a class without stats).
  if (query.includes('class=knight')) {
    await page.evaluate(() =>
      (
        window.__test as unknown as {
          setStats(values: Record<string, number>): void;
        }
      ).setStats({ str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 }),
    );
  }
}
const state = (page: Page): Promise<SliceState> =>
  page.evaluate(() => window.__test!.state() as unknown as SliceState);

test('AC-7: bench=1 gives an enemy pool of 300', async ({ page }) => {
  await open(page, '?test=1&bench=1&seed=1');
  const s = await state(page);
  expect(s.enemies!.total).toBe(300);
  expect(s.pools.find((pool) => pool.name === 'enemies')!.total).toBe(300);
});

test('AC-6: bench=1 gives a projectile pool of 200', async ({ page }) => {
  await open(page, '?test=1&bench=1&seed=1');
  expect((await state(page)).projectiles!.total).toBe(200);
});

test('AC-7: without bench=1 the pool stays 150', async ({ page }) => {
  await open(page, '?test=1&seed=1');
  expect((await state(page)).enemies!.total).toBe(150);
});

test('AC-7: bench({ frames: 30 }) returns finite timings for 300 enemies and wakes the overlay', async ({
  page,
}) => {
  await open(page, '?test=1&bench=1&seed=1');
  const result = await page.evaluate(() =>
    (window.__test as unknown as BenchApi).bench({ frames: 30 }),
  );
  expect(result.frames).toBe(30);
  expect(result.enemies).toBe(300);
  expect(result.projectiles).toBeGreaterThanOrEqual(190);
  expect(result.gems).toBe(200);
  for (const n of [result.p50Ms, result.p95Ms, result.maxMs]) {
    expect(Number.isFinite(n)).toBe(true);
    expect(n).toBeGreaterThanOrEqual(0);
  }
  expect(result.p50Ms).toBeLessThanOrEqual(result.p95Ms);
  expect(result.p95Ms).toBeLessThanOrEqual(result.maxMs);
  expect(['none', 'arcade']).toContain(result.separation);
  expect((await state(page)).overlayVisible).toBe(true);
});

test('AC-5: bench({ frames: 30 }) runs with 3 Orbit blades, Pulse firing and Orbit hitting', async ({
  page,
}) => {
  await open(page, '?test=1&bench=1&seed=1');
  const result = await page.evaluate(() =>
    (window.__test as unknown as BenchApi).bench({ frames: 30 }),
  );
  expect(result.orbitBlades).toBe(3);
  expect(result.novas).toBeGreaterThanOrEqual(1);
  expect(result.orbitHits).toBeGreaterThanOrEqual(1);
});

test('AC-5: after the bench the HUD loadout lists Orbit and Pulse at level 5', async ({ page }) => {
  await open(page, '?test=1&bench=1&seed=1');
  await page.evaluate(() => (window.__test as unknown as BenchApi).bench({ frames: 10 }));
  const hud = await page.evaluate(
    () => (window.__test!.state() as unknown as { hud: { skills: string[] } }).hud,
  );
  expect(hud.skills).toContain('Sight 5');
  expect(hud.skills).toContain('Magnum Break 5');
});

test('AC-7: sep=arcade is reported in the bench result', async ({ page }) => {
  await open(page, '?test=1&bench=1&seed=1&sep=arcade');
  const result = await page.evaluate(() =>
    (window.__test as unknown as BenchApi).bench({ frames: 10 }),
  );
  expect(result.separation).toBe('arcade');
});

test('AC-7: bench with invalid frames throws RangeError', async ({ page }) => {
  await open(page, '?test=1&bench=1&seed=1');
  const names = await page.evaluate(() => {
    const api = window.__test as unknown as BenchApi;
    return [0, -1, 1.5].map((frames) => {
      try {
        api.bench({ frames });
        return 'none';
      } catch (e) {
        return e instanceof RangeError ? 'RangeError' : String(e);
      }
    });
  });
  expect(names).toEqual(['RangeError', 'RangeError', 'RangeError']);
});

test('AC-7: bench after the run has ended throws an Error', async ({ page }) => {
  await open(page, '?test=1&seed=1');
  await page.evaluate(() => {
    const api = window.__test as unknown as {
      setSkills(on: boolean): void;
      spawn(type: string, count: number, at: { x: number; y: number }): number;
    };
    api.setSkills(false);
    api.spawn('walker', 1, { x: 0, y: 0 });
    window.__test!.step(7000);
  });
  const s = (await page.evaluate(() => window.__test!.state())) as unknown as {
    gameOver: unknown;
  };
  expect(s.gameOver).not.toBeNull();
  const outcome = await page.evaluate(() => {
    try {
      (window.__test as unknown as BenchApi).bench({ frames: 5 });
      return 'none';
    } catch (e) {
      return e instanceof Error ? 'Error' : String(e);
    }
  });
  expect(outcome).toBe('Error');
});

test('AC-7: bench builds its formation around the player, so nothing is recycled', async ({
  page,
}) => {
  await open(page, '?test=1&bench=1&seed=1');
  await page.evaluate(() => {
    const api = window.__test as unknown as {
      setInvincible(on: boolean): void;
      setMove(x: number, y: number): void;
      setPickup(on: boolean): void;
    };
    // Slice 05: collected gems would level up and pause the walk (bench() throws while paused).
    api.setPickup(false);
    api.setInvincible(true);
    api.setMove(1, 0);
    window.__test!.step(10000);
    api.setMove(0, 0);
  });
  const recycledOf = async (): Promise<number> =>
    (
      (await page.evaluate(() => window.__test!.state())) as unknown as {
        enemies: { recycled: number };
      }
    ).enemies.recycled;
  // Auto-spawned walkers may already have been recycled while the player walked away.
  const recycledBefore = await recycledOf();
  const result = await page.evaluate(() =>
    (window.__test as unknown as BenchApi).bench({ frames: 30 }),
  );
  expect(result.enemies).toBe(300);
  expect((await recycledOf()) - recycledBefore).toBe(0);
});

test('AC-6: bench({ frames: 30 }) keeps the damage number pool nearly full during timed frames', async ({
  page,
}) => {
  await open(page, '?test=1&bench=1&seed=1');
  const result = await page.evaluate(() =>
    (window.__test as unknown as BenchApi).bench({ frames: 30 }),
  );
  expect(result.damageNumbers).toBeGreaterThanOrEqual(50);
  expect(result.damageNumbers).toBeLessThanOrEqual(60);
});

// Slice 18 AC-5: the knight bench scenario (few frames here; the floors of 660 frames are for npm run bench).

test('AC-5: bench({ build: "knight" }) runs with the Knight kit and reports build, strikes, provokeMarksMax, callOuts', async ({
  page,
}) => {
  await open(page, '?test=1&bench=1&seed=1&class=knight');
  const result = await page.evaluate(() =>
    (window.__test as unknown as BenchApi).bench({ frames: 90, warmup: 30, build: 'knight' }),
  );
  expect(result.build).toBe('knight');
  expect(result.frames).toBe(90);
  expect(result.enemies).toBe(300);
  expect(Number.isFinite(result.p95Ms)).toBe(true);
  expect(result.strikes).toBeGreaterThanOrEqual(1);
  expect(result.provokeMarksMax).toBeGreaterThanOrEqual(1);
  expect(result.callOuts).toBeGreaterThanOrEqual(1);
});

// Slice 19g AC-5: the knight bench plays the real Knight with the 7 evolved skills (Bash replaced by Sonic Wave).
// This replaces the slice 18 case that listed Bash, Magnum Break, Provoke and Endure (owner-approved build change).
const KNIGHT_BENCH_SKILLS = [
  'clashingSpiral',
  'sonicWave',
  'hundredSpears',
  'stormBlast',
  'dragonBreath',
  'ignitionBreak',
  'frenzy',
];

test('AC-5: the knight bench runs as the Knight with exactly the 7 evolved skills (no Bash)', async ({
  page,
}) => {
  await open(page, '?test=1&bench=1&seed=1&class=knight');
  await page.evaluate(() =>
    (window.__test as unknown as BenchApi).bench({ frames: 10, build: 'knight' }),
  );
  const s = (await page.evaluate(() => window.__test!.state())) as unknown as {
    character: string | null;
    skills: { id: string }[];
  };
  expect(s.character).toBe('knight');
  const owned = s.skills.map((skill) => skill.id).filter((id) => id !== 'fireBolt');
  expect(owned.sort()).toEqual([...KNIGHT_BENCH_SKILLS].sort());
  expect(s.skills.map((skill) => skill.id)).not.toContain('bash');
});

test('AC-5: the default bench build stays wizard', async ({ page }) => {
  await open(page, '?test=1&bench=1&seed=1');
  const result = await page.evaluate(() =>
    (window.__test as unknown as BenchApi).bench({ frames: 10 }),
  );
  expect(result.build ?? 'wizard').toBe('wizard');
});

test('AC-5: sep=arcade is reported for the knight bench too', async ({ page }) => {
  await open(page, '?test=1&bench=1&seed=1&sep=arcade&class=knight');
  const result = await page.evaluate(() =>
    (window.__test as unknown as BenchApi).bench({ frames: 10, build: 'knight' }),
  );
  expect(result.separation).toBe('arcade');
  expect(result.build).toBe('knight');
});

// Slice 19g review regressions (AC-5).

test('AC-5: class=knight with the default bench build does not throw', async ({ page }) => {
  await open(page, '?test=1&bench=1&seed=1&class=knight');
  const result = await page.evaluate(() =>
    (window.__test as unknown as BenchApi).bench({ frames: 10 }),
  );
  expect(result.frames).toBe(10);
});

async function ownedIds(page: Page): Promise<string[]> {
  const s = (await page.evaluate(() => window.__test!.state())) as unknown as {
    skills: { id: string }[];
  };
  return s.skills.map((skill) => skill.id);
}

test('AC-5: the knight build runs on a wizard-class page (no Bash owned) and owns Sonic Wave once', async ({
  page,
}) => {
  await open(page, '?test=1&bench=1&seed=1');
  const result = await page.evaluate(() =>
    (window.__test as unknown as BenchApi).bench({ build: 'knight', frames: 10 }),
  );
  expect(result.build).toBe('knight');
  const ids = await ownedIds(page);
  expect(ids.filter((id) => id === 'sonicWave')).toHaveLength(1);
  expect(ids).not.toContain('bash');
});

test('AC-5: two knight bench calls on one class=knight page do not throw and keep Sonic Wave once', async ({
  page,
}) => {
  await open(page, '?test=1&bench=1&seed=1&class=knight');
  const names = await page.evaluate(() => {
    const api = window.__test as unknown as BenchApi;
    return [1, 2].map(() => {
      try {
        api.bench({ build: 'knight', frames: 10 });
        return 'ok';
      } catch (e) {
        return String(e);
      }
    });
  });
  expect(names).toEqual(['ok', 'ok']);
  const ids = await ownedIds(page);
  expect(ids.filter((id) => id === 'sonicWave')).toHaveLength(1);
  expect(ids).not.toContain('bash');
});
