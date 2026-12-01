import { expect, test, type Page } from '@playwright/test';
import { setUpgradePool, step } from './helpers/runHooks';
import { openClass, rootAll } from './helpers/bash';
import { takeUpgrade } from './helpers/loadout';
import {
  FRAME_MS,
  kit,
  openKit,
  pauseWithEsc,
  resumeWithEsc,
  spawnTough,
  stepUntilKit,
} from './helpers/swordmanKit';
import {
  CALL_OUT_GAP_PX,
  CALL_OUT_MS,
  EPS,
  callOutAlphaAt,
  callOutRiseAt,
  looks,
  poolOf,
  restartWithEnter,
  runUntilGameOver,
  stepUntilLooks,
  type LooksState,
} from './helpers/castLooks';

// Slice 18 AC-2..AC-4: skill call-out. Swordman run, spawning off, pickup off, invincible unless
// mortal, player idle at (0, 0), Bash off unless a case needs it. Nova casts report the clock at
// the cast; a reading may be one frame (16.7 ms) older or younger than the frame the call-out was
// first seen, so formula checks accept either age.

const MAGNUM_BREAK_TEXT = 'Magnum Break!!';

/** Swordman with Magnum Break L1 taken and a brute parked in its range. */
async function openWithMagnumBreak(page: Page, options: { mortal?: boolean } = {}): Promise<void> {
  await openKit(page, options);
  await takeUpgrade(page, 'magnumBreak');
  await setUpgradePool(page, null);
  await spawnTough(page, 'brute', { x: 50, y: 0 });
  await rootAll(page);
}

/** Checks the position and alpha of a visible call-out `sinceMs` after the frame it was first seen. */
function expectCallOutAt(s: LooksState, sinceMs: number): void {
  const callOut = s.callOut!;
  const riseNow = callOut.playerTop - CALL_OUT_GAP_PX - callOut.bottomY;
  expect(riseNow).toBeGreaterThanOrEqual(callOutRiseAt(sinceMs) - 0.5);
  expect(riseNow).toBeLessThanOrEqual(callOutRiseAt(sinceMs + FRAME_MS) + 0.5);
  expect(callOut.alpha).toBeLessThanOrEqual(callOutAlphaAt(sinceMs) + EPS);
  expect(callOut.alpha).toBeGreaterThanOrEqual(callOutAlphaAt(sinceMs + FRAME_MS) - EPS);
}

test('AC-2: before any cast the call-out is hidden', async ({ page }) => {
  await openKit(page);
  const s = await looks(page);
  expect(s.callOut).not.toBeNull();
  expect(s.callOut!.visible).toBe(false);
  expect(s.callOut!.shownCount).toBe(0);
});

test('AC-2: Magnum Break shows "Magnum Break!!" centred over the player head on its first cast', async ({
  page,
}) => {
  await openWithMagnumBreak(page);
  const s = await stepUntilLooks(page, (state) => state.callOut!.shownCount >= 1, 30);
  const callOut = s.callOut!;
  expect(callOut.shownCount).toBe(1);
  expect(callOut.visible).toBe(true);
  expect(callOut.text).toBe(MAGNUM_BREAK_TEXT);
  expect(Math.abs(callOut.x - s.player!.x)).toBeLessThanOrEqual(1);
  // Bottom 4 px above the sprite top at +0 ms (up to one frame of rise already).
  expectCallOutAt(s, 0);
  expect(callOut.playerTop - CALL_OUT_GAP_PX - callOut.bottomY).toBeLessThan(1);
});

test('AC-2: the call-out rises 12 px over 900 ms, keeps alpha 1 until +600 ms, fades to 0 at +900 ms, then hides', async ({
  page,
}) => {
  await openWithMagnumBreak(page);
  const first = await stepUntilLooks(page, (state) => state.callOut!.shownCount >= 1, 30);
  const seenMs = first.elapsedMs;
  let sawHidden = false;
  let sawFading = false;
  let sawFull = false;
  for (let frame = 0; frame < 70; frame++) {
    await step(page, FRAME_MS);
    const s = await looks(page);
    const sinceMs = s.elapsedMs - seenMs;
    if (s.callOut!.visible) {
      expectCallOutAt(s, sinceMs);
      if (sinceMs + FRAME_MS <= 600) {
        expect(s.callOut!.alpha).toBeCloseTo(1, 2);
        sawFull = true;
      }
      if (sinceMs - FRAME_MS > 600) {
        expect(s.callOut!.alpha).toBeLessThan(1);
        sawFading = true;
      }
    } else {
      sawHidden = true;
      expect(sinceMs).toBeGreaterThanOrEqual(CALL_OUT_MS - FRAME_MS);
      break;
    }
  }
  expect(sawFull).toBe(true);
  expect(sawFading).toBe(true);
  expect(sawHidden).toBe(true);
});

test('AC-2: Provoke shows "Provoke!!" on its cast', async ({ page }) => {
  await openKit(page);
  await takeUpgrade(page, 'provoke');
  await setUpgradePool(page, null);
  await spawnTough(page, 'walker', { x: 100, y: 0 });
  await rootAll(page);
  const s = await stepUntilLooks(page, (state) => state.callOut!.shownCount >= 1, 30);
  expect(s.callOut!.visible).toBe(true);
  expect(s.callOut!.text).toBe('Provoke!!');
});

test('AC-2: Endure shows "Endure!!" when it activates (mortal player, walker on the player), not before', async ({
  page,
}) => {
  await openKit(page, { mortal: true });
  await takeUpgrade(page, 'endure');
  await setUpgradePool(page, null);
  await step(page, 100);
  expect((await looks(page)).callOut!.shownCount).toBe(0);
  await spawnTough(page, 'walker', { x: 0, y: 0 });
  const before = (await kit(page)).player!.hp;
  await stepUntilKit(page, (state) => state.player!.hp < before - 0.0001, 200);
  const s = await looks(page);
  expect(s.callOut!.shownCount).toBe(1);
  expect(s.callOut!.visible).toBe(true);
  expect(s.callOut!.text).toBe('Endure!!');
});

test('AC-2 (amendment): Endure call-out sits above the shield icon', async ({ page }) => {
  const ICON_SIZE_PX = 24;
  await openKit(page, { mortal: true });
  await takeUpgrade(page, 'endure');
  await setUpgradePool(page, null);
  await spawnTough(page, 'walker', { x: 0, y: 0 });
  const before = (await kit(page)).player!.hp;
  await stepUntilKit(page, (state) => state.player!.hp < before - 0.0001, 200);
  const s = (await looks(page)) as LooksState & {
    buffs: { iconVisible: boolean; iconBottomY: number }[];
  };
  const icon = s.buffs[0]!;
  expect(icon.iconVisible).toBe(true);
  expect(s.callOut!.visible).toBe(true);
  // Needs an icon top readout: assumed iconBottomY - 24 until a field such as iconTopY exists.
  const iconTop = icon.iconBottomY - ICON_SIZE_PX;
  const rise = iconTop - CALL_OUT_GAP_PX - s.callOut!.bottomY;
  // Bottom 4 px above the icon top at +0 ms, plus up to one frame of rise.
  expect(rise).toBeGreaterThanOrEqual(-0.5);
  expect(rise).toBeLessThanOrEqual(callOutRiseAt(FRAME_MS) + 0.5);
  // Clearly not the sprite-top position (the icon sits above the sprite top).
  expect(s.callOut!.bottomY).toBeLessThan(s.callOut!.playerTop - CALL_OUT_GAP_PX - 2);
});

test('AC-2: Bash never shows a call-out', async ({ page }) => {
  await openKit(page, { bashOn: true });
  await spawnTough(page, 'brute', { x: 50, y: 0 });
  await rootAll(page);
  let strikes = 0;
  for (let frame = 0; frame < 240; frame++) {
    await step(page, FRAME_MS);
    const s = await looks(page);
    expect(s.callOut!.visible).toBe(false);
    expect(s.callOut!.shownCount).toBe(0);
    strikes = s.strikes?.fired ?? 0;
  }
  expect(strikes).toBeGreaterThanOrEqual(2);
});

test('AC-2: Fire Bolt never shows a call-out', async ({ page }) => {
  await openClass(page, 'wizard');
  await spawnTough(page, 'brute', { x: 150, y: 0 });
  await rootAll(page);
  for (let frame = 0; frame < 240; frame++) {
    await step(page, FRAME_MS);
    const s = await looks(page);
    expect(s.callOut!.visible).toBe(false);
    expect(s.callOut!.shownCount).toBe(0);
  }
});

test('AC-3: Magnum Break (2000 ms cooldown) calls out on casts 1, 4, 7: at 0, 6000 and 12000 ms', async ({
  page,
}) => {
  await openKit(page);
  await takeUpgrade(page, 'magnumBreak');
  await setUpgradePool(page, null);
  // One page.evaluate for the whole 13 s (one frame per step): per-frame round trips made this too slow.
  const calls = await page.evaluate(
    ({ frameMs, totalMs }) => {
      const api = window.__test as unknown as {
        step(ms: number): void;
        spawn(t: string, c: number, a: { x: number; y: number }, o: { hp: number }): number;
        state(): {
          elapsedMs: number;
          enemyList: { x: number; y: number }[];
          callOut: { shownCount: number };
        };
      };
      const started: number[] = [];
      let lastCount = 0;
      for (let elapsed = 0; elapsed < totalMs; elapsed += frameMs) {
        // Knockback pushes the brute out of reach: keep one inside it.
        const near = api.state().enemyList.some((enemy) => Math.hypot(enemy.x, enemy.y) < 70);
        if (!near) api.spawn('brute', 1, { x: 40, y: 0 }, { hp: 100000 });
        api.step(frameMs);
        const after = api.state();
        if (after.callOut.shownCount > lastCount) {
          lastCount = after.callOut.shownCount;
          started.push(after.elapsedMs);
        }
      }
      return started;
    },
    { frameMs: FRAME_MS, totalMs: 13000 },
  );
  expect(calls).toHaveLength(3);
  expect(calls[0]!).toBeLessThan(500);
  expect(Math.abs(calls[1]! - calls[0]! - 6000)).toBeLessThanOrEqual(2 * FRAME_MS);
  expect(Math.abs(calls[2]! - calls[1]! - 6000)).toBeLessThanOrEqual(2 * FRAME_MS);
});

test('AC-3: a call-out from another skill replaces the visible one (newest wins, one at a time)', async ({
  page,
}) => {
  await openWithMagnumBreak(page);
  await stepUntilLooks(page, (state) => state.callOut!.shownCount >= 1, 30);
  await takeUpgrade(page, 'provoke');
  await setUpgradePool(page, null);
  const s = await stepUntilLooks(page, (state) => state.callOut!.shownCount >= 2, 40);
  expect(s.callOut!.visible).toBe(true);
  expect(s.callOut!.text).toBe('Provoke!!');
  // The replacement restarts the timing: back near full alpha and the bottom of its rise.
  expect(s.callOut!.alpha).toBeCloseTo(1, 2);
  expect(s.callOut!.playerTop - CALL_OUT_GAP_PX - s.callOut!.bottomY).toBeLessThan(2);
  // Magnum Break is inside its 5000 ms gap: it does not take the text back.
  for (let frame = 0; frame < 30; frame++) {
    await step(page, FRAME_MS);
    const later = await looks(page);
    expect(later.callOut!.text).not.toBe(MAGNUM_BREAK_TEXT);
    expect(later.callOut!.shownCount).toBe(2);
  }
});

test('AC-3: the call-out freezes while paused', async ({ page }) => {
  await openWithMagnumBreak(page);
  await stepUntilLooks(page, (state) => state.callOut!.shownCount >= 1, 30);
  await step(page, 200);
  await pauseWithEsc(page);
  const paused = await looks(page);
  expect(paused.callOut!.visible).toBe(true);
  await step(page, 1000);
  const later = await looks(page);
  expect(later.callOut!.visible).toBe(true);
  expect(later.callOut!.alpha).toBeCloseTo(paused.callOut!.alpha, 6);
  expect(later.callOut!.bottomY).toBeCloseTo(paused.callOut!.bottomY, 6);
  await resumeWithEsc(page);
});

test('AC-3: the call-out hides at run end and is cleared on restart', async ({ page }) => {
  await openWithMagnumBreak(page, { mortal: true });
  const shown = await stepUntilLooks(page, (state) => state.callOut!.shownCount >= 1, 30);
  expect(shown.callOut!.visible).toBe(true);
  const ended = await runUntilGameOver(page);
  if (ended.callOut !== null) expect(ended.callOut.visible).toBe(false);
  await restartWithEnter(page);
  const restarted = await looks(page);
  expect(restarted.callOut === null || restarted.callOut.visible === false).toBe(true);
  expect(restarted.callOut === null || restarted.callOut.shownCount === 0).toBe(true);
});

test('AC-4: one circle Image and one call-out Text exist from run start (pools castCircle 1, callOut 1)', async ({
  page,
}) => {
  await openKit(page);
  expect(await poolOf(page, 'castCircle')).toMatchObject({ total: 1 });
  expect(await poolOf(page, 'callOut')).toMatchObject({ total: 1 });
  const names = (await looks(page)).pools.map((pool) => pool.name);
  // Registered after every existing pool, so pool order and seeded runs stay as they were.
  expect(names.indexOf('castCircle')).toBe(names.length - 2);
  expect(names.indexOf('callOut')).toBe(names.length - 1);
});

test('AC-4: after many casts both pools still total 1 (nothing is created per cast)', async ({
  page,
}) => {
  await openWithMagnumBreak(page);
  await takeUpgrade(page, 'provoke');
  await setUpgradePool(page, null);
  for (let second = 0; second < 8; second++) await step(page, 1000);
  const s = await looks(page);
  expect(s.callOut!.shownCount).toBeGreaterThanOrEqual(2);
  expect(await poolOf(page, 'castCircle')).toMatchObject({ total: 1 });
  expect(await poolOf(page, 'callOut')).toMatchObject({ total: 1 });
});

test('AC-4: a Wizard run has the same two pools of 1 and casts keep it that way', async ({
  page,
}) => {
  await openClass(page, 'wizard');
  await spawnTough(page, 'brute', { x: 150, y: 0 });
  await rootAll(page);
  await step(page, 4000);
  expect((await looks(page)).castCircle!.shownCount).toBeGreaterThanOrEqual(2);
  expect(await poolOf(page, 'castCircle')).toMatchObject({ total: 1 });
  expect(await poolOf(page, 'callOut')).toMatchObject({ total: 1 });
});
