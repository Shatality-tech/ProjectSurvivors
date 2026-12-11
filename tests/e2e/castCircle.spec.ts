import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { setMove, setUpgradePool, step } from './helpers/runHooks';
import { openClass, rootAll } from './helpers/bash';
import { takeUpgrade } from './helpers/loadout';
import { FRAME_MS, openKit, pauseWithEsc, resumeWithEsc, spawnTough } from './helpers/knightKit';
import {
  EPS,
  FIRE_MAIN,
  circleAlphaAt,
  circleScaleAt,
  looks,
  restartWithEnter,
  runUntilGameOver,
  stepUntilLooks,
} from './helpers/castLooks';

// Slice 18 AC-1: casting circle. Wizard run (Fire Bolt L1), rooted brute at (150, 0), spawning off,
// pickup off, invincible, player idle at (0, 0). A projectile fires on PRE_UPDATE with the previous
// frame's clock, so a circle's age may be one frame (16.7 ms) older than the elapsed time since the
// frame the cast was first seen: readings are accepted for either age.

const CIRCLE_HIDE_MIN_MS = 200 - FRAME_MS;

async function openWizardWithBrute(page: Page): Promise<void> {
  await openClass(page, 'wizard');
  await spawnTough(page, 'brute', { x: 150, y: 0 });
  await rootAll(page);
}

test('AC-1: before any cast the circle is hidden', async ({ page }) => {
  await openClass(page, 'wizard');
  const s = await looks(page);
  expect(s.castCircle).not.toBeNull();
  expect(s.castCircle!.visible).toBe(false);
  expect(s.castCircle!.shownCount).toBe(0);
});

test('AC-1: on the Fire Bolt frame the circle shows at the feet, tinted fire main', async ({
  page,
}) => {
  await openWizardWithBrute(page);
  const s = await stepUntilLooks(page, (state) => state.castCircle!.shownCount >= 1);
  const circle = s.castCircle!;
  expect(circle.shownCount).toBe(1);
  expect(circle.visible).toBe(true);
  expect(circle.tint).toBe(FIRE_MAIN);
  expect(Math.abs(circle.x - s.player!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(circle.y - circle.feetY)).toBeLessThanOrEqual(1);
  // The feet are below the player's centre.
  expect(circle.feetY).toBeGreaterThan(s.player!.y);
});

test('AC-1: scale 0.6 to 1.0 and alpha 0.8 to 0 over 200 ms of run clock, then it hides', async ({
  page,
}) => {
  await openWizardWithBrute(page);
  const first = await stepUntilLooks(page, (state) => state.castCircle!.shownCount >= 1);
  const castSeenMs = first.elapsedMs;
  let sawHidden = false;
  for (let frame = 0; frame < 20; frame++) {
    await step(page, FRAME_MS);
    const s = await looks(page);
    const sinceMs = s.elapsedMs - castSeenMs;
    const circle = s.castCircle!;
    if (circle.visible) {
      // The cast was at most one frame before it was first seen: age is sinceMs or sinceMs + 1 frame.
      expect(circle.scale).toBeGreaterThanOrEqual(circleScaleAt(sinceMs) - EPS);
      expect(circle.scale).toBeLessThanOrEqual(circleScaleAt(sinceMs + FRAME_MS) + EPS);
      expect(circle.alpha).toBeLessThanOrEqual(circleAlphaAt(sinceMs) + EPS);
      expect(circle.alpha).toBeGreaterThanOrEqual(circleAlphaAt(sinceMs + FRAME_MS) - EPS);
    } else {
      sawHidden = true;
      expect(sinceMs).toBeGreaterThanOrEqual(CIRCLE_HIDE_MIN_MS);
      break;
    }
  }
  expect(sawHidden).toBe(true);
});

test('AC-1: the circle follows the player while visible', async ({ page }) => {
  await openWizardWithBrute(page);
  const first = await stepUntilLooks(page, (state) => state.castCircle!.shownCount >= 1);
  await setMove(page, 1, 0);
  await step(page, FRAME_MS);
  await step(page, FRAME_MS);
  const moved = await looks(page);
  expect(moved.castCircle!.visible).toBe(true);
  expect(moved.player!.x).toBeGreaterThan(first.player!.x + 1);
  expect(Math.abs(moved.castCircle!.x - moved.player!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(moved.castCircle!.y - moved.castCircle!.feetY)).toBeLessThanOrEqual(1);
  expect(moved.castCircle!.x - first.castCircle!.x).toBeGreaterThan(1);
});

test('AC-1: a new cast restarts the circle (shownCount 2, scale back near 0.6)', async ({
  page,
}) => {
  await openWizardWithBrute(page);
  await stepUntilLooks(page, (state) => state.castCircle!.shownCount >= 1);
  const second = await stepUntilLooks(page, (state) => state.castCircle!.shownCount >= 2, 200);
  expect(second.castCircle!.visible).toBe(true);
  expect(second.castCircle!.scale).toBeLessThan(circleScaleAt(2 * FRAME_MS) + EPS);
  expect(second.castCircle!.alpha).toBeGreaterThan(circleAlphaAt(2 * FRAME_MS) - EPS);
});

test('AC-1: the circle freezes while paused', async ({ page }) => {
  await openWizardWithBrute(page);
  await stepUntilLooks(page, (state) => state.castCircle!.shownCount >= 1);
  await pauseWithEsc(page);
  const paused = await looks(page);
  await step(page, 500);
  const later = await looks(page);
  expect(later.castCircle!.visible).toBe(paused.castCircle!.visible);
  expect(later.castCircle!.scale).toBeCloseTo(paused.castCircle!.scale, 6);
  expect(later.castCircle!.alpha).toBeCloseTo(paused.castCircle!.alpha, 6);
  await resumeWithEsc(page);
});

test('AC-1: the circle is hidden at run end', async ({ page }) => {
  await openClass(page, 'wizard', false);
  await spawnTough(page, 'walker', { x: 0, y: 0 });
  await step(page, FRAME_MS * 3);
  expect((await looks(page)).castCircle!.shownCount).toBeGreaterThanOrEqual(1);
  const ended = await runUntilGameOver(page);
  if (ended.castCircle !== null) expect(ended.castCircle.visible).toBe(false);
  await restartWithEnter(page);
  const restarted = await looks(page);
  expect(restarted.castCircle === null || restarted.castCircle.visible === false).toBe(true);
});

test('AC-1: a Knight never shows the circle (Bash, Magnum Break, Provoke are physical or no-damage)', async ({
  page,
}) => {
  await openKit(page, { bashOn: true });
  await takeUpgrade(page, 'magnumBreak');
  await takeUpgrade(page, 'provoke');
  await setUpgradePool(page, null);
  await spawnTough(page, 'brute', { x: 60, y: 0 });
  await rootAll(page);
  let anyCast = false;
  for (let frame = 0; frame < 240; frame++) {
    await step(page, FRAME_MS);
    const s = await looks(page);
    expect(s.castCircle!.visible).toBe(false);
    expect(s.castCircle!.shownCount).toBe(0);
    if ((s.strikes?.fired ?? 0) > 0) anyCast = true;
  }
  expect(anyCast).toBe(true);
});
