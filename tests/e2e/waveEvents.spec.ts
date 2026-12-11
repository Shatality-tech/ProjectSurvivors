import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { setMove } from './helpers/runHooks';
import { setSpawning, setStage, stepFrames } from './helpers/waves';
import { applyStatus } from './helpers/statuses';
import { openQuiet, spawnEnemy } from './helpers/pickups';

// Slice 44b (docs/slices/44b-wave-events.md): closing ring and crossing swarm. AC-1 is unit
// (data and rules), AC-5's visual check and AC-6's bench / balance / soak are manual / QA.
// Quiet Knight run on stage 1 (seed 1, skills / gem pickup / spawning off, invincible, idle at the
// origin). Event 0 is the swarm of 12 (2 x 6 Thief Bugs), event 1 the ring of 20 Tarou.
// Velocities are px/s. `startWaveEvent` throws while the stage name banner is up (first 1500 ms).

const BANNER_CLEAR_FRAMES = 100; // 1667 ms, past the 1500 ms stage name banner
const RING_RADIUS = 600;
const SWARM_SPEED = 240;
const SWARM_SPACING = 32;
const POOL = 150;

interface EventEnemy {
  type: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  crossing: boolean;
  fromEvent: boolean;
}

interface WaveEventsState {
  fired: number;
  rings: number;
  swarms: number;
  spawned: number;
  skipped: number;
  left: number;
  crossing: number;
  nextIndex: number;
  lastKind: 'ring' | 'swarm' | null;
  lastAtMs: number;
}

interface EventState {
  kills: number;
  player: { x: number; y: number } | null;
  enemies: { active: number } | null;
  enemyList: EventEnemy[];
  gems: { active: number; total: number; xpTotal: number } | null;
  fusions: { total: number; alive: number; maxFuses: number };
  stageBanner: string | null;
  waveEvents: WaveEventsState;
}

const read = (page: Page): Promise<EventState> =>
  page.evaluate(() => window.__test!.state() as unknown as EventState);

const startEvent = (page: Page, index: number) =>
  page.evaluate(
    (i) => (window.__test as unknown as { startWaveEvent(i: number): void }).startWaveEvent(i),
    index,
  );

/** Quiet Knight run, stepped past the stage name banner so `startWaveEvent` is allowed. */
async function openReady(page: Page): Promise<void> {
  await openQuiet(page);
  await stepFrames(page, BANNER_CLEAR_FRAMES);
}

/** Steps `ms` of run time in one call (the stepper renders at most every 100 ms of real time). */
const stepMs = (page: Page, ms: number) => page.evaluate((m) => window.__test!.step(m), ms);

const speedOf = (e: EventEnemy): number => Math.hypot(e.vx, e.vy);

/** Fires the swarm and steps one frame so every member has a velocity. */
async function fireSwarm(page: Page): Promise<EventState> {
  await startEvent(page, 0);
  await stepFrames(page, 1);
  return read(page);
}

/** Unit crossing direction d, recovered from the band: it points from the band toward the player. */
function crossDir(s: EventState): { x: number; y: number } {
  const list = s.enemyList;
  const cx = list.reduce((sum, e) => sum + e.x, 0) / list.length - s.player!.x;
  const cy = list.reduce((sum, e) => sum + e.y, 0) / list.length - s.player!.y;
  const length = Math.hypot(cx, cy);
  return { x: -cx / length, y: -cy / length };
}

test.describe('AC-2: closing ring', () => {
  test('AC-2: a ring of 20 Tarou appears 600 px out at k x 18 degrees and closes in 2000 ms', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openReady(page);
    const before = await read(page);
    expect(before.enemies!.active).toBe(0);
    expect(before.waveEvents).toMatchObject({ fired: 0, rings: 0, spawned: 0 });

    await startEvent(page, 1);
    const s = await read(page);
    expect(s.enemies!.active).toBe(20);
    expect(s.enemyList).toHaveLength(20);
    expect(s.enemyList.every((e) => e.type === 'tarou')).toBe(true);
    expect(s.enemyList.every((e) => e.fromEvent && !e.crossing)).toBe(true);

    const p = s.player!;
    const matched = new Set<number>();
    for (const e of s.enemyList) {
      expect(Math.abs(Math.hypot(e.x - p.x, e.y - p.y) - RING_RADIUS)).toBeLessThanOrEqual(1);
      const degrees = ((Math.atan2(e.y - p.y, e.x - p.x) * 180) / Math.PI + 360) % 360;
      const k = Math.round(degrees / 18) % 20;
      const diff = Math.abs(degrees - (k === 0 && degrees > 180 ? 360 : k * 18));
      expect(diff).toBeLessThanOrEqual(0.5);
      matched.add(k);
    }
    expect(matched.size).toBe(20);
    expect(s.waveEvents).toMatchObject({ fired: 1, rings: 1, swarms: 0, spawned: 20, skipped: 0 });

    await stepMs(page, 2000);
    const after = await read(page);
    expect(after.enemyList).toHaveLength(20);
    for (const e of after.enemyList) {
      expect(Math.hypot(e.x - p.x, e.y - p.y)).toBeLessThan(RING_RADIUS - 100);
    }
  });

  test('AC-2: startWaveEvent rejects an index outside the stage schedule', async ({ page }) => {
    test.setTimeout(60_000);
    await openReady(page);
    await expect(startEvent(page, 4)).rejects.toThrow();
    await expect(startEvent(page, -1)).rejects.toThrow();
    await expect(startEvent(page, 1.5)).rejects.toThrow();
    expect((await read(page)).waveEvents.fired).toBe(0);
  });
});

test.describe('AC-3: crossing swarm', () => {
  test('AC-3: 12 Thief Bugs in 2 rows x 6, all crossing with the same velocity d x 240', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openReady(page);
    const s = await fireSwarm(page);
    expect(s.enemyList).toHaveLength(12);
    expect(s.enemyList.every((e) => e.type === 'thiefBug' && e.crossing && e.fromEvent)).toBe(true);
    expect(s.waveEvents).toMatchObject({
      fired: 1,
      swarms: 1,
      rings: 0,
      spawned: 12,
      skipped: 0,
      crossing: 12,
      lastKind: 'swarm',
    });

    const first = s.enemyList[0]!;
    for (const e of s.enemyList) {
      expect(Math.abs(speedOf(e) - SWARM_SPEED)).toBeLessThanOrEqual(1);
      expect(Math.abs(e.vx - first.vx)).toBeLessThanOrEqual(1);
      expect(Math.abs(e.vy - first.vy)).toBeLessThanOrEqual(1);
    }

    // Layout: along d the members fall into 2 rows of 6, one spacing apart.
    const d = crossDir(s);
    expect(Math.abs(first.vx - d.x * SWARM_SPEED)).toBeLessThanOrEqual(2);
    expect(Math.abs(first.vy - d.y * SWARM_SPEED)).toBeLessThanOrEqual(2);
    const along = s.enemyList.map((e) => e.x * d.x + e.y * d.y);
    const rowsAt = [...new Set(along.map((a) => Math.round(a / 2)))];
    expect(rowsAt).toHaveLength(2);
    const sorted = [...along].sort((a, b) => a - b);
    expect(sorted[11]! - sorted[0]!).toBeCloseTo(SWARM_SPACING, 0);
    expect(sorted.slice(0, 6).every((a) => Math.abs(a - sorted[0]!) < 2)).toBe(true);
    // Sideways: 6 members per row span 5 x 32 = 160 px.
    const side = s.enemyList.map((e) => -e.x * d.y + e.y * d.x);
    expect(Math.max(...side) - Math.min(...side)).toBeCloseTo(5 * SWARM_SPACING, 0);
  });

  test('AC-3: the band does not steer when the player moves sideways', async ({ page }) => {
    test.setTimeout(120_000);
    await openReady(page);
    const s = await fireSwarm(page);
    const d = crossDir(s);
    const before = s.enemyList.map((e) => ({ vx: e.vx, vy: e.vy }));
    await setMove(page, -d.y, d.x); // perpendicular to d
    await stepFrames(page, 20);
    const after = await read(page);
    expect(
      Math.hypot(after.player!.x - s.player!.x, after.player!.y - s.player!.y),
    ).toBeGreaterThan(20);
    after.enemyList.forEach((e, i) => {
      expect(Math.abs(e.vx - before[i]!.vx)).toBeLessThanOrEqual(1);
      expect(Math.abs(e.vy - before[i]!.vy)).toBeLessThanOrEqual(1);
      expect(e.crossing).toBe(true);
    });
  });

  test('AC-3: a stunned member stops, then resumes along d after the stun', async ({ page }) => {
    test.setTimeout(120_000);
    await openReady(page);
    const s = await fireSwarm(page);
    const target = 3;
    const original = s.enemyList[target]!;
    expect(await applyStatus(page, target, 'stun', { durationMs: 1000 })).toBe(1);
    await stepFrames(page, 3);
    const stunned = (await read(page)).enemyList[target]!;
    expect(speedOf(stunned)).toBeLessThan(1);
    expect(stunned.crossing).toBe(true);

    await stepMs(page, 1200);
    const after = (await read(page)).enemyList[target]!;
    expect(Math.abs(after.vx - original.vx)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.vy - original.vy)).toBeLessThanOrEqual(1);
  });

  test('AC-3: after 8000 ms all 12 have left: crossing 0, left 12, kills and gems unchanged', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openReady(page);
    const start = await read(page);
    await fireSwarm(page);
    await stepMs(page, 8000);
    const s = await read(page);
    expect(s.waveEvents.crossing).toBe(0);
    expect(s.waveEvents.left).toBe(12);
    expect(s.enemyList).toHaveLength(0);
    expect(s.kills).toBe(start.kills);
    expect(s.gems!.total).toBe(start.gems!.total);
    expect(s.gems!.xpTotal).toBe(start.gems!.xpTotal);
  });

  test('AC-3: the same seed gives the same swarm direction on two fresh loads', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const first = await (await browser.newContext()).newPage();
    const second = await (await browser.newContext()).newPage();
    await openReady(first);
    await openReady(second);
    const a = await fireSwarm(first);
    const b = await fireSwarm(second);
    expect(b.enemyList).toEqual(a.enemyList);
  });
});

test.describe('AC-4: scheduled firing', () => {
  test('AC-4: with spawning on the swarm fires exactly on frame 3600 (1:00), nothing else', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await openQuiet(page);
    await setSpawning(page, true);
    await stepFrames(page, 3599);
    let s = await read(page);
    expect(s.waveEvents.fired).toBe(0);
    expect(s.waveEvents.nextIndex).toBe(0);

    await stepFrames(page, 1);
    s = await read(page);
    expect(s.waveEvents.fired).toBe(1);
    expect(s.waveEvents.swarms).toBe(1);
    expect(s.waveEvents.rings).toBe(0);
    expect(s.waveEvents.lastKind).toBe('swarm');
    expect(s.waveEvents.lastAtMs).toBeCloseTo(60000, 3);
    expect(s.waveEvents.nextIndex).toBe(1);
    expect(s.waveEvents.spawned).toBe(12);
  });

  test('AC-4: with spawning off over 1:00 the event is dropped and stays dropped when spawning resumes', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await openQuiet(page);
    for (let done = 0; done < 3700; done += 100) await stepFrames(page, 100);
    let s = await read(page);
    expect(s.waveEvents.fired).toBe(0);
    expect(s.waveEvents.spawned).toBe(0);
    expect(s.waveEvents.nextIndex).toBe(1);

    await setSpawning(page, true);
    await stepFrames(page, 120);
    s = await read(page);
    expect(s.waveEvents.fired).toBe(0);
    expect(s.waveEvents.swarms).toBe(0);
  });

  test('AC-4: setStage(2) restarts the schedule (nextIndex back to 0)', async ({ page }) => {
    test.setTimeout(240_000);
    await openQuiet(page);
    for (let done = 0; done < 3700; done += 100) await stepFrames(page, 100);
    expect((await read(page)).waveEvents.nextIndex).toBe(1);
    await setStage(page, 2);
    expect((await read(page)).waveEvents.nextIndex).toBe(0);
  });

  test('AC-4: with the pool nearly full only the free slots spawn and skipped counts the rest', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openReady(page);
    expect(await spawnEnemy(page, 'tarou', POOL - 5, { x: 700, y: 0 })).toBe(POOL - 5);
    await startEvent(page, 1);
    const s = await read(page);
    expect(s.enemies!.active).toBe(POOL);
    expect(s.waveEvents).toMatchObject({ fired: 1, rings: 1, spawned: 5, skipped: 15 });
    expect(s.enemyList.filter((e) => e.fromEvent)).toHaveLength(5);
  });
});

test.describe('AC-5: warning banner', () => {
  for (const [index, text] of [
    [1, 'Surrounded!'],
    [0, 'Swarm!'],
  ] as const) {
    test(`AC-5: the ${text} banner shows for 1500 ms after the event fires, then hides`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await openReady(page);
      expect((await read(page)).stageBanner).toBeNull();
      await startEvent(page, index);
      expect((await read(page)).stageBanner).toBe(text);
      await stepMs(page, 1400);
      expect((await read(page)).stageBanner).toBe(text);
      await stepMs(page, 200);
      expect((await read(page)).stageBanner).toBeNull();
    });
  }
});

test.describe('AC-6: events do not take the stream room', () => {
  const RUN_FRAMES_BEFORE = 1200; // 0:20
  const RUN_FRAMES_AFTER = 300; // to 0:25

  async function run(page: Page, fireRing: boolean): Promise<EventState> {
    await openQuiet(page);
    await setSpawning(page, true);
    for (let done = 0; done < RUN_FRAMES_BEFORE; done += 300) await stepFrames(page, 300);
    if (fireRing) await startEvent(page, 1);
    await stepFrames(page, RUN_FRAMES_AFTER);
    return read(page);
  }

  test('AC-6: same seed, a ring at 0:20 leaves the stream enemies and fusions equal at 0:25', async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const pageA = await (await browser.newContext()).newPage();
    const pageB = await (await browser.newContext()).newPage();
    const a = await run(pageA, true);
    const b = await run(pageB, false);
    expect(a.enemyList.filter((e) => e.fromEvent).length).toBeGreaterThan(0);
    expect(b.enemyList.filter((e) => e.fromEvent)).toHaveLength(0);
    const streamA = a.enemyList.filter((e) => !e.fromEvent).length;
    const streamB = b.enemyList.filter((e) => !e.fromEvent).length;
    expect(streamA).toBe(streamB);
    expect(a.fusions.total).toBe(b.fusions.total);
  });
});

test.describe('Review: full pool', () => {
  test('Review: a due spawn with a full pool fuses instead of being lost', async ({ page }) => {
    test.setTimeout(120_000);
    await openReady(page);
    expect(await spawnEnemy(page, 'tarou', 10, { x: 700, y: 0 })).toBe(10);
    // Ring events (20, then 24 Tarou) fill the rest of the pool; they sit outside the stream cap.
    for (let i = 0; i < 10 && (await read(page)).enemies!.active < POOL; i++) {
      await startEvent(page, i % 2 === 0 ? 1 : 3);
    }
    let s = await read(page);
    expect(s.enemies!.active).toBe(POOL);
    expect(s.enemyList.filter((e) => !e.fromEvent)).toHaveLength(10);
    expect(s.fusions.total).toBe(0);

    await setSpawning(page, true);
    await stepMs(page, 3000);
    s = await read(page);
    expect(s.fusions.total).toBeGreaterThan(0);
    expect(s.enemies!.active).toBeLessThanOrEqual(POOL);
    const fused = s.enemyList as (EventEnemy & { fuses: number })[];
    expect(fused.filter((e) => e.fromEvent && e.fuses > 0)).toHaveLength(0);
    expect(fused.filter((e) => !e.fromEvent && e.fuses > 0).length).toBeGreaterThan(0);
  });
});
