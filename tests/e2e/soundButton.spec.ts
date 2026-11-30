import { expect, test, type Page } from '@playwright/test';
import {
  audioState,
  canvasPoint,
  dieByBrute,
  fullState,
  openRun,
  setFireBoltOn,
  step,
} from './helpers/audio';
import { grantXp } from './helpers/runHooks';

// Slice 12 AC-6: volume button, M key. Click-to-begin is production-only (no __test), so its
// decision is covered by the wantsClickToBegin unit test in tests/unit/launchParams.test.ts.

const LEVEL_VOLUMES = [1, 0.6, 0.3, 0];

/** Clicks the sound button where state().audio.button says it is, then steps one frame. */
async function clickButton(page: Page, stepAfter = true): Promise<void> {
  const { button } = await audioState(page);
  const point = await canvasPoint(page, button.x, button.y);
  await page.mouse.click(point.x, point.y);
  if (stepAfter) await step(page, 17);
}

async function pressM(page: Page): Promise<void> {
  await page.keyboard.press('m');
  await step(page, 17);
}

test('AC-6: the button starts at level 0 (100 %), unmuted, visible in the bottom-right corner', async ({
  page,
}) => {
  await openRun(page);
  const audio = await audioState(page);
  expect(audio.volumeLevel).toBe(0);
  expect(audio.volume).toBe(1);
  expect(audio.muted).toBe(false);
  expect(audio.button.visible).toBe(true);
  expect(audio.button.x).toBeGreaterThan(960 * 0.85);
  expect(audio.button.x).toBeLessThanOrEqual(960);
  expect(audio.button.y).toBeGreaterThan(540 * 0.85);
  expect(audio.button.y).toBeLessThanOrEqual(540);
});

test('AC-6: clicking cycles 100 % > 60 % > 30 % > muted > 100 % and wraps around', async ({
  page,
}) => {
  await openRun(page);
  const expectedLevels = [1, 2, 3, 0, 1];
  for (const level of expectedLevels) {
    await clickButton(page);
    const audio = await audioState(page);
    expect(audio.volumeLevel).toBe(level);
    expect(audio.muted).toBe(level === 3);
    expect(audio.volume).toBe(LEVEL_VOLUMES[level]);
  }
});

test('AC-6: the icon frame follows the level (3 waves, 2, 1, speaker with X)', async ({ page }) => {
  await openRun(page);
  const frames: number[] = [(await audioState(page)).button.frame];
  for (let i = 0; i < 3; i += 1) {
    await clickButton(page);
    frames.push((await audioState(page)).button.frame);
  }
  expect(frames).toEqual([0, 1, 2, 3]);
});

test('AC-6: M mutes and keeps the level; a second M restores it', async ({ page }) => {
  await openRun(page);
  await clickButton(page);
  expect((await audioState(page)).volumeLevel).toBe(1);
  await pressM(page);
  let audio = await audioState(page);
  expect(audio.muted).toBe(true);
  expect(audio.volumeLevel).toBe(1);
  await pressM(page);
  audio = await audioState(page);
  expect(audio.muted).toBe(false);
  expect(audio.volumeLevel).toBe(1);
  expect(audio.volume).toBe(0.6);
});

test('AC-6: M from the muted level 3 unmutes to 100 %', async ({ page }) => {
  await openRun(page);
  for (let i = 0; i < 3; i += 1) await clickButton(page);
  expect((await audioState(page)).muted).toBe(true);
  await pressM(page);
  const audio = await audioState(page);
  expect(audio.muted).toBe(false);
  expect(audio.volumeLevel).toBe(0);
  expect(audio.volume).toBe(1);
});

test('AC-6: a click while muted by M unmutes at the current level and does not step down', async ({
  page,
}) => {
  await openRun(page);
  await clickButton(page);
  await pressM(page);
  expect((await audioState(page)).muted).toBe(true);
  await clickButton(page);
  const audio = await audioState(page);
  expect(audio.muted).toBe(false);
  expect(audio.volumeLevel).toBe(1);
  expect(audio.volume).toBe(0.6);
});

test('AC-6: holding M (key repeat) toggles only once', async ({ page }) => {
  await openRun(page);
  await page.keyboard.down('m');
  await page.keyboard.down('m');
  await page.keyboard.down('m');
  await page.keyboard.up('m');
  await step(page, 17);
  expect((await audioState(page)).muted).toBe(true);
});

test('AC-6: clicking the button during a run does not pause or change the scene', async ({
  page,
}) => {
  await openRun(page);
  await setFireBoltOn(page, false);
  const before = await fullState(page);
  await clickButton(page);
  const after = await fullState(page);
  expect(after.scene).toBe('Game');
  expect(after.overlay).toBeNull();
  expect(after.paused).toBe(false);
  expect(after.frames).toBe(before.frames + 1);
});

test('AC-6: clicking the button with the level-up open does not pick a card', async ({ page }) => {
  await openRun(page);
  await setFireBoltOn(page, false);
  const s = await fullState(page);
  await grantXp(page, s.xpToNext - s.xp);
  await step(page, 17);
  expect((await fullState(page)).overlay).toBe('levelUp');
  expect((await audioState(page)).button.visible).toBe(true);
  const levelBefore = (await fullState(page)).level;
  await clickButton(page);
  const after = await fullState(page);
  expect(after.overlay).toBe('levelUp');
  expect(after.level).toBe(levelBefore);
  expect((await audioState(page)).volumeLevel).toBe(1);
});

test('AC-6: the button is visible and clickable on the pause overlay, without resuming', async ({
  page,
}) => {
  await openRun(page);
  await page.keyboard.press('Escape');
  await step(page, 17);
  expect((await fullState(page)).overlay).toBe('pause');
  expect((await audioState(page)).button.visible).toBe(true);
  await clickButton(page);
  expect((await fullState(page)).overlay).toBe('pause');
  expect((await audioState(page)).volumeLevel).toBe(1);
});

test('AC-6: on GameOver the button is visible and a click does not restart', async ({ page }) => {
  await openRun(page);
  await dieByBrute(page);
  expect((await audioState(page)).button.visible).toBe(true);
  await clickButton(page);
  const s = await fullState(page);
  expect(s.scene).toBe('GameOver');
  expect((await audioState(page)).volumeLevel).toBe(1);
});

test('AC-6: on the menu the button is visible, a click does not start the run, M does not start it', async ({
  page,
}) => {
  await page.goto('/?test=1&seed=1&menu=1');
  await page.waitForFunction(
    () => (window.__test?.state() as unknown as { scene?: string } | undefined)?.scene === 'Menu',
  );
  await page.waitForFunction(
    () => (window.__test?.state() as unknown as { audio?: unknown } | undefined)?.audio !== null,
  );
  let audio = await audioState(page);
  expect(audio.button.visible).toBe(true);
  const point = await canvasPoint(page, audio.button.x, audio.button.y);
  await page.mouse.click(point.x, point.y);
  await page.waitForFunction(
    () =>
      (window.__test!.state() as unknown as { audio: { volumeLevel: number } }).audio
        .volumeLevel === 1,
  );
  await page.keyboard.press('m');
  await page.waitForFunction(
    () => (window.__test!.state() as unknown as { audio: { muted: boolean } }).audio.muted === true,
  );
  await page.waitForTimeout(300);
  const s = await fullState(page);
  expect(s.scene).toBe('Menu');
  expect(s.ready).toBe(false);
  audio = await audioState(page);
  expect(audio.volumeLevel).toBe(1);
});

test('AC-6: the setting survives a restart in the same page load', async ({ page }) => {
  await openRun(page);
  await clickButton(page);
  await clickButton(page);
  expect((await audioState(page)).volumeLevel).toBe(2);
  await dieByBrute(page);
  await page.keyboard.press('Enter');
  await step(page, 17);
  expect((await fullState(page)).scene).toBe('Game');
  const audio = await audioState(page);
  expect(audio.volumeLevel).toBe(2);
  expect(audio.volume).toBe(0.3);
});

test('AC-6: the setting is not kept across a reload', async ({ page }) => {
  await openRun(page);
  await clickButton(page);
  expect((await audioState(page)).volumeLevel).toBe(1);
  await openRun(page);
  expect((await audioState(page)).volumeLevel).toBe(0);
});
