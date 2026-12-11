import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';

// Slice 08 AC-3. Real-time waits are allowed here only BEFORE ready (stated exception: the menu
// runs on the real-time drive() loop before Game is created).

interface MenuState {
  scene: string;
  ready: boolean;
  frames: number;
  elapsedMs: number;
  audioLocked: boolean;
}

const MENU_URL = '/?test=1&seed=1&menu=1';
const GAME_SIZE = { width: 960, height: 540 };
const START_BUTTON_CENTRE = { x: 480, y: 300 };

const menuState = (page: Page): Promise<MenuState> =>
  page.evaluate(() => window.__test!.state() as unknown as MenuState);

async function openMenu(page: Page): Promise<void> {
  await page.goto(MENU_URL);
  await page.waitForFunction(
    () => (window.__test?.state() as unknown as MenuState | undefined)?.scene === 'Menu',
  );
}

/** Maps a point in 960x540 game coordinates to page coordinates via the canvas bounding box. */
async function canvasPoint(
  page: Page,
  gameX: number,
  gameY: number,
): Promise<{ x: number; y: number }> {
  const box = await page.locator('canvas').boundingBox();
  expect(box).not.toBeNull();
  return {
    x: box!.x + (gameX * box!.width) / GAME_SIZE.width,
    y: box!.y + (gameY * box!.height) / GAME_SIZE.height,
  };
}

async function recordAudioLocked(page: Page): Promise<void> {
  const before = (await menuState(page)).audioLocked;
  test.info().annotations.push({ type: 'audioLockedBeforeGesture', description: String(before) });
}

async function expectFreshGame(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__test?.ready === true);
  const s = await menuState(page);
  expect(s.ready).toBe(true);
  expect(s.scene).toBe('Game');
  expect(s.frames).toBe(0);
  expect(s.elapsedMs).toBe(0);
  await page.waitForFunction(
    () => (window.__test!.state() as unknown as MenuState).audioLocked === false,
  );
}

test('AC-3: menu=1 boots into the Menu scene, not ready, and stays there', async ({ page }) => {
  await openMenu(page);
  const s = await menuState(page);
  expect(s.scene).toBe('Menu');
  expect(s.ready).toBe(false);
  await page.waitForTimeout(500);
  const later = await menuState(page);
  expect(later.scene).toBe('Menu');
  expect(later.ready).toBe(false);
});

test('AC-3: Enter on the menu starts a fresh run (frames 0, elapsedMs 0, audio unlocked)', async ({
  page,
}) => {
  await openMenu(page);
  await recordAudioLocked(page);
  await page.keyboard.press('Enter');
  await expectFreshGame(page);
});

test('AC-3: Space on the menu starts a fresh run', async ({ page }) => {
  await openMenu(page);
  await recordAudioLocked(page);
  await page.keyboard.press('Space');
  await expectFreshGame(page);
});

test('AC-3: clicking the Start button starts a fresh run', async ({ page }) => {
  await openMenu(page);
  await recordAudioLocked(page);
  const point = await canvasPoint(page, START_BUTTON_CENTRE.x, START_BUTTON_CENTRE.y);
  await page.mouse.click(point.x, point.y);
  await expectFreshGame(page);
});

test('AC-3: time spent on the menu does not count (elapsedMs 0 after a delay)', async ({
  page,
}) => {
  await openMenu(page);
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await expectFreshGame(page);
});

test('AC-3: clicking the canvas outside the button does not start the run', async ({ page }) => {
  await openMenu(page);
  const point = await canvasPoint(page, 100, 60);
  await page.mouse.click(point.x, point.y);
  await page.waitForTimeout(300);
  const s = await menuState(page);
  expect(s.scene).toBe('Menu');
  expect(s.ready).toBe(false);
});

test('AC-3: Enter then Space in quick succession starts one run (stays Game, frames 0)', async ({
  page,
}) => {
  await openMenu(page);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await expectFreshGame(page);
});

test('AC-3: without menu=1, ?test=1 boots straight into Game', async ({ page }) => {
  await page.goto('/?test=1&seed=1');
  await page.waitForFunction(() => window.__test?.ready === true);
  expect((await menuState(page)).scene).toBe('Game');
});
