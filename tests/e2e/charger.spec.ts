import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { setMove } from './helpers/runHooks';
import { setSpawning, setStage, stepFrames } from './helpers/waves';
import { applyStatus } from './helpers/statuses';
import {
  openQuiet,
  pulseSpawning,
  spawnEnemy,
  stepToJustBeforeElite,
  type EliteState,
} from './helpers/pickups';

// Slice 44 (docs/slices/44-charger-behaviour.md): the Thief Bug Male charge. AC-5 and AC-6 are
// manual / QA. Quiet Knight run (skills, gem pickup and spawning off, invincible, idle at the
// origin) with stage 1. Numbers: range 200 px (min 60), wind-up 600 ms, dash 360 px/s for 500 ms,
// cooldown 4000 ms, first charge 1500 ms after spawn. Velocities are px/s.

const FRAME_MS = 1000 / 60;
const RANGE_PX = 200;
const MIN_RANGE_PX = 60;
const WINDUP_FRAMES = 36; // 600 ms
const DASH_FRAMES = 30; // 500 ms
const COOLDOWN_MS = 4000;
const RECYCLE_RADIUS = 900;

type ChargePhase = 'chase' | 'windup' | 'dash';

interface ChargerEnemy {
  type: string;
  x: number;
  y: number;
  hp: number;
  fuses: number;
  phase: ChargePhase;
  vx: number;
  vy: number;
}

interface ChargerState {
  player: { x: number; y: number } | null;
  enemies: { active: number } | null;
  enemyList: ChargerEnemy[];
  behaviours: { charges: number; cancels: number; winding: number; dashing: number };
  fusions: { total: number; alive: number; maxFuses: number };
  elite: EliteState & { phase: ChargePhase };
}

const read = (page: Page): Promise<ChargerState> =>
  page.evaluate(() => window.__test!.state() as unknown as ChargerState);

const speedOf = (enemy: ChargerEnemy): number => Math.hypot(enemy.vx, enemy.vy);

const distanceTo = (s: ChargerState, enemy: { x: number; y: number }): number =>
  Math.hypot(enemy.x - s.player!.x, enemy.y - s.player!.y);

/** One frame (1000/60 ms) of the run. */
const frame = (page: Page) => stepFrames(page, 1);

/**
 * Steps single frames until `done` holds (bounded). Returns the state of that frame and how many
 * frames were stepped. Fails when `maxFrames` pass first.
 */
async function stepUntil(
  page: Page,
  done: (s: ChargerState) => boolean,
  maxFrames: number,
  label: string,
): Promise<{ s: ChargerState; frames: number }> {
  for (let frames = 1; frames <= maxFrames; frames++) {
    await frame(page);
    const s = await read(page);
    if (done(s)) return { s, frames };
  }
  throw new Error(`${label}: not reached within ${maxFrames} frames`);
}

/** Spawns one Thief Bug Male at (x, 0) on the idle player and returns nothing else. */
async function spawnCharger(page: Page, x: number, y = 0): Promise<void> {
  expect(await spawnEnemy(page, 'thiefBugMale', 1, { x, y })).toBe(1);
}

test.describe('AC-1: charge cycle', () => {
  test('AC-1: chase until within 200 px and 1500 ms old; wind-up 600 ms at speed 0; dash 500 ms at 360 px/s along the locked direction; then chase', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    await spawnCharger(page, 300);

    let s = await read(page);
    expect(s.enemyList[0]!.phase).toBe('chase');
    expect(s.behaviours).toEqual({ charges: 0, cancels: 0, winding: 0, dashing: 0 });

    // Chase: 300 px away at 50 px/s the enemy reaches 200 px after about 2 s; never winds up before.
    let frames = 0;
    while (s.enemyList[0]!.phase === 'chase' && frames < 400) {
      const before = distanceTo(s, s.enemyList[0]!);
      await frame(page);
      frames++;
      s = await read(page);
      if (s.enemyList[0]!.phase !== 'chase') {
        // The wind-up began on this frame: it was in range and at least 1500 ms old.
        expect(before).toBeLessThanOrEqual(RANGE_PX + 2);
        expect(frames * FRAME_MS).toBeGreaterThanOrEqual(1500 - FRAME_MS);
      }
    }
    expect(s.enemyList[0]!.phase).toBe('windup');
    expect(s.behaviours.winding).toBe(1);
    expect(s.behaviours.dashing).toBe(0);

    // Wind-up: speed 0 for 600 ms.
    const windStart = { x: s.enemyList[0]!.x, y: s.enemyList[0]!.y };
    let windupFrames = 0;
    while (s.enemyList[0]!.phase === 'windup' && windupFrames < 80) {
      expect(speedOf(s.enemyList[0]!)).toBeLessThan(1);
      await frame(page);
      windupFrames++;
      s = await read(page);
    }
    expect(Math.abs(windupFrames - WINDUP_FRAMES)).toBeLessThanOrEqual(2);
    expect(s.enemyList[0]!.phase).toBe('dash');
    expect(
      Math.hypot(s.enemyList[0]!.x - windStart.x, s.enemyList[0]!.y - windStart.y),
    ).toBeLessThanOrEqual(7); // stood still through wind-up; at most one dash frame (6 px)

    // Dash: 360 +- 1 px/s toward the player (the origin; the enemy is on +x) for 500 ms.
    expect(s.behaviours.charges).toBe(1);
    expect(s.behaviours.dashing).toBe(1);
    const dashStart = { x: s.enemyList[0]!.x, y: s.enemyList[0]!.y };
    const dir = { x: -dashStart.x, y: -dashStart.y };
    const dirLength = Math.hypot(dir.x, dir.y);
    let dashFrames = 0;
    while (s.enemyList[0]!.phase === 'dash' && dashFrames < 80) {
      const enemy = s.enemyList[0]!;
      expect(Math.abs(speedOf(enemy) - 360)).toBeLessThanOrEqual(1);
      expect((enemy.vx * dir.x + enemy.vy * dir.y) / (speedOf(enemy) * dirLength)).toBeGreaterThan(
        0.999,
      );
      await frame(page);
      dashFrames++;
      s = await read(page);
    }
    expect(Math.abs(dashFrames - DASH_FRAMES)).toBeLessThanOrEqual(2);
    expect(s.enemyList[0]!.phase).toBe('chase');
    expect(s.behaviours).toMatchObject({ charges: 1, dashing: 0, winding: 0 });
    // About 180 px covered in a straight line.
    const covered = Math.hypot(s.enemyList[0]!.x - dashStart.x, s.enemyList[0]!.y - dashStart.y);
    expect(covered).toBeGreaterThan(170);
    expect(covered).toBeLessThan(190);
  });

  test('AC-1: the dash does not turn when the player moves during wind-up or dash', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    await spawnCharger(page, 300);
    await stepUntil(page, (st) => st.enemyList[0]!.phase === 'windup', 400, 'windup');
    // Player walks up (+y is down; any direction other than the enemy's) during the wind-up.
    await setMove(page, 0, -1);
    const dashing = await stepUntil(page, (st) => st.enemyList[0]!.phase === 'dash', 80, 'dash');
    const first = dashing.s.enemyList[0]!;
    expect(Math.abs(first.vy)).toBeLessThan(1); // the lock was on the player at wind-up start (y ~ 0)
    expect(first.vx).toBeLessThan(-359);
    await setMove(page, -1, 0); // and again during the dash
    await frame(page);
    const after = await read(page);
    expect(after.enemyList[0]!.phase).toBe('dash');
    expect(after.enemyList[0]!.vx).toBeCloseTo(first.vx, 3);
    expect(after.enemyList[0]!.vy).toBeCloseTo(first.vy, 3);
  });

  test('AC-1: after the dash no new wind-up starts for 4000 ms, then the next one does', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await openQuiet(page);
    await spawnCharger(page, 300);
    await stepUntil(page, (st) => st.enemyList[0]!.phase === 'dash', 400, 'first dash');
    const { frames: dashFrames } = await stepUntil(
      page,
      (st) => st.enemyList[0]!.phase === 'chase',
      80,
      'dash end',
    );
    expect(dashFrames).toBeGreaterThan(0);

    // Keep the charger inside the 60..200 band by walking away (+x) when it gets close, so only
    // the cooldown can keep it from winding up.
    let framesSinceDashEnd = 0;
    let windupAtMs = -1;
    while (framesSinceDashEnd < 400 && windupAtMs < 0) {
      const s = await read(page);
      const distance = distanceTo(s, s.enemyList[0]!);
      await setMove(page, distance < 120 ? 1 : 0, 0);
      await stepFrames(page, 3);
      framesSinceDashEnd += 3;
      const after = await read(page);
      if (after.enemyList[0]!.phase !== 'chase') windupAtMs = framesSinceDashEnd * FRAME_MS;
    }
    expect(windupAtMs).toBeGreaterThanOrEqual(COOLDOWN_MS - 4 * FRAME_MS);
    expect(windupAtMs).toBeLessThanOrEqual(COOLDOWN_MS + 6 * FRAME_MS);
  });

  test('AC-1: a charger 0..60 px from the player stays in chase (no wind-up at contact)', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    await spawnCharger(page, 40);
    for (let i = 0; i < 12; i++) {
      await stepFrames(page, 15); // 3 s: well past the 1500 ms first-charge delay
      const s = await read(page);
      expect(distanceTo(s, s.enemyList[0]!)).toBeLessThan(MIN_RANGE_PX);
      expect(s.enemyList[0]!.phase).toBe('chase');
    }
    expect((await read(page)).behaviours).toEqual({
      charges: 0,
      cancels: 0,
      winding: 0,
      dashing: 0,
    });
  });
});

test.describe('AC-2: statuses cancel the charge', () => {
  test('AC-2: a stun in wind-up holds it; afterwards it is in chase (never dash) and waits 4000 ms from the stun', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    await spawnCharger(page, 300);
    await stepUntil(page, (st) => st.enemyList[0]!.phase === 'windup', 400, 'windup');
    expect(await applyStatus(page, 0, 'stun', { durationMs: 1000 })).toBe(1);

    await frame(page);
    let s = await read(page);
    expect(s.enemyList[0]!.phase).toBe('chase');
    expect(speedOf(s.enemyList[0]!)).toBeLessThan(1); // held
    expect(s.behaviours).toMatchObject({ cancels: 1, charges: 0, winding: 0, dashing: 0 });

    // From the cancel on, no wind-up or dash for 4000 ms (less a frame of slack).
    const frames = Math.floor(COOLDOWN_MS / FRAME_MS) - 3;
    for (let i = 0; i < frames; i += 5) {
      await stepFrames(page, 5);
      s = await read(page);
      expect(s.enemyList[0]!.phase).toBe('chase');
    }
    expect(s.behaviours).toMatchObject({ cancels: 1, charges: 0 });
  });

  test('AC-2: a knockback during the dash moves it and the dash is gone', async ({ page }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    await spawnCharger(page, 300);
    await stepUntil(page, (st) => st.enemyList[0]!.phase === 'dash', 500, 'dash');
    // Let it dash a few frames, then push it away from the player (source at the player).
    await stepFrames(page, 5);
    let s = await read(page);
    expect(s.enemyList[0]!.phase).toBe('dash');
    expect(await applyStatus(page, 0, 'knockback', { distance: 60, sourceX: 0, sourceY: 0 })).toBe(
      1,
    );

    await frame(page);
    s = await read(page);
    expect(s.enemyList[0]!.phase).toBe('chase');
    expect(s.behaviours).toMatchObject({ charges: 1, cancels: 1, dashing: 0 });
    // Not dashing again: phase stays chase for the old dash remainder and well beyond.
    for (let i = 0; i < 12; i++) {
      await stepFrames(page, 5);
      s = await read(page);
      expect(s.enemyList[0]!.phase).toBe('chase');
    }
    expect(s.behaviours.charges).toBe(1);
  });
});

test.describe('AC-3: who charges', () => {
  for (const type of ['tarou', 'thiefBug']) {
    test(`AC-3: ${type} at 150 px never leaves chase over 5 s`, async ({ page }) => {
      test.setTimeout(120_000);
      await openQuiet(page);
      expect(await spawnEnemy(page, type, 1, { x: 150, y: 0 })).toBe(1);
      for (let i = 0; i < 60; i++) {
        await stepFrames(page, 5); // 60 x 5 frames = 5 s
        const s = await read(page);
        expect(s.enemyList[0]!.phase).toBe('chase');
      }
      expect((await read(page)).behaviours).toEqual({
        charges: 0,
        cancels: 0,
        winding: 0,
        dashing: 0,
      });
    });
  }

  test('AC-3: a Thief Bug Male at 150 px does wind up (the contrast case)', async ({ page }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    await spawnCharger(page, 150);
    const { s } = await stepUntil(page, (st) => st.enemyList[0]!.phase === 'windup', 200, 'windup');
    expect(s.behaviours.winding).toBe(1);
  });

  test('AC-3: the culvert elite (Thief Bug Male, 2:00) winds up (state().elite.phase)', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await openQuiet(page);
    await stepToJustBeforeElite(page);
    await pulseSpawning(page);
    let s = await read(page);
    expect(s.elite).toMatchObject({ spawned: true, alive: true, phase: 'chase' });
    // It spawns 600 px out at 50 px/s: in range after about 8 s.
    ({ s } = await stepUntil(page, (st) => st.elite.phase === 'windup', 1200, 'elite windup'));
    expect(s.behaviours.winding).toBe(1);
    ({ s } = await stepUntil(page, (st) => st.elite.phase === 'dash', 80, 'elite dash'));
    expect(s.behaviours.charges).toBe(1);
  });

  test('AC-3: a fused Thief Bug Male winds up', async ({ page }) => {
    test.setTimeout(240_000);
    await openQuiet(page);
    // Stage time 2:00: brutes join the mix. A due brute fuses into the farthest Thief Bug Male
    // when the cap is full. Fill the cap (100) with Thief Bug Males, spread on a wide ring so the
    // crowd is not deep, and track the fused one by fuses > 0.
    await stepToJustBeforeElite(page);
    for (let i = 0; i < 100; i++) {
      const angle = (i / 100) * 2 * Math.PI;
      const radius = 450 + 4 * i; // 450..846 px: a thin spiral, not a packed disc
      const at = {
        x: Math.round(radius * Math.cos(angle)),
        y: Math.round(radius * Math.sin(angle)),
      };
      expect(await spawnEnemy(page, 'thiefBugMale', 1, at)).toBe(1);
    }
    expect((await read(page)).enemies!.active).toBe(100);
    await setSpawning(page, true);
    let s = await read(page);
    for (let i = 0; i < 600 && s.fusions.alive === 0; i++) {
      await frame(page);
      s = await read(page);
    }
    expect(s.fusions.alive).toBeGreaterThan(0);

    // Walk toward the fused one (it is the farthest) until it is in the charge band and winds up.
    let fusedWound = false;
    for (let i = 0; i < 600 && !fusedWound; i++) {
      const fused = s.enemyList.find((e) => e.fuses > 0);
      expect(fused).toBeDefined();
      const dx = fused!.x - s.player!.x;
      const dy = fused!.y - s.player!.y;
      const distance = Math.hypot(dx, dy);
      await setMove(page, distance > 150 ? dx / distance : 0, distance > 150 ? dy / distance : 0);
      await stepFrames(page, 2);
      s = await read(page);
      fusedWound = s.enemyList.some((e) => e.fuses > 0 && e.phase === 'windup');
    }
    expect(fusedWound).toBe(true);
  });
});

test.describe('AC-4: life reset and determinism', () => {
  test('AC-4: after setStage(1) a Thief Bug Male spawned at 150 px does not wind up for 1500 ms', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    // Wind one up and release everything with setStage(1).
    await spawnCharger(page, 150);
    await stepUntil(page, (st) => st.enemyList[0]!.phase === 'windup', 200, 'first windup');
    await setStage(page, 1);
    expect((await read(page)).enemyList).toEqual([]);

    await spawnCharger(page, 150);
    let s = await read(page);
    expect(s.enemyList[0]!.phase).toBe('chase');
    // 1500 ms is 90 frames; stay in chase through frame 88 (a frame of slack), then wind up.
    for (let i = 0; i < 88; i++) {
      await frame(page);
      s = await read(page);
      expect(s.enemyList[0]!.phase, `frame ${i + 1}`).toBe('chase');
    }
    const { frames } = await stepUntil(
      page,
      (st) => st.enemyList[0]!.phase === 'windup',
      40,
      'windup',
    );
    expect(88 + frames).toBeGreaterThanOrEqual(89);
    expect(88 + frames).toBeLessThanOrEqual(95);
  });

  test('AC-4: a recycled charger (beyond 900 px) comes back in chase', async ({ page }) => {
    test.setTimeout(180_000);
    await openQuiet(page);
    await spawnCharger(page, 150);
    // Walk away on +x (160 px/s); the charger follows at 50 px/s until it is past 900 px.
    await setMove(page, 1, 0);
    let recycled = false;
    let previous = 0;
    for (let i = 0; i < 700 && !recycled; i++) {
      await stepFrames(page, 3);
      const s = await read(page);
      const enemy = s.enemyList[0]!;
      const distance = distanceTo(s, enemy);
      recycled = previous > RECYCLE_RADIUS - 100 && distance < previous - 200;
      if (recycled) {
        expect(enemy.phase).toBe('chase');
        expect(s.behaviours.winding).toBe(0);
      }
      previous = distance;
    }
    expect(recycled).toBe(true);
  });

  test('AC-4: seed 1 with spawning on, two fresh loads over 2:30 give equal charges (> 0) and enemy lists', async ({
    browser,
  }) => {
    test.setTimeout(300_000);
    async function run() {
      const page = await browser.newPage();
      try {
        await openQuiet(page);
        await setSpawning(page, true);
        for (let done = 0; done < 9000; done += 600) await stepFrames(page, 600);
        const s = await read(page);
        return { charges: s.behaviours.charges, list: s.enemyList };
      } finally {
        await page.close();
      }
    }
    const first = await run();
    const second = await run();
    expect(first.charges).toBeGreaterThan(0);
    expect(second.charges).toBe(first.charges);
    expect(second.list).toEqual(first.list);
  });
});
