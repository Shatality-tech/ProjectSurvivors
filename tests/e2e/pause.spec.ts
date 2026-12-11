import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { totalXpToReach } from '../../src/progression/rules/xpCurve';
import {
  collectErrors,
  grantXp,
  open as openQuiet,
  pickFireBolt,
  pickUpgrade,
  setInvincible,
  setUpgradePool,
  setMove,
  setSkills,
  spawn,
  state,
  step,
} from './helpers/runHooks';

/** Slice 07 decision 1: Bolt-only level-up pool, so these Bolt/Heal tests keep their meaning. */
async function open(page: Page, query?: string, quiet?: boolean): Promise<void> {
  await openQuiet(page, query, quiet);
  await setUpgradePool(page, ['fireBolt']);
}

/** Dispatches the window blur event the browser fires when the page loses focus. */
const blur = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('blur')));
const focus = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('focus')));
/** Fires visibilitychange with document.hidden redefined, as the harness spec does. */
const setHidden = (page: Page, hidden: boolean) =>
  page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => (h ? 'hidden' : 'visible'),
    });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);

/** Asserts that a 1000 ms step changes neither the run clock nor the player position. */
async function expectFrozen(page: Page): Promise<void> {
  const before = await state(page);
  await step(page, 1000);
  const after = await state(page);
  expect(after.elapsedMs).toBe(before.elapsedMs);
  expect(after.frames).toBe(before.frames);
  expect(after.player!.x).toBe(before.player!.x);
  expect(after.overlay).toBe(before.overlay);
}

test('AC-5: Escape pauses the run (clock and player frozen) and a second Escape resumes it', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await open(page);
  await setMove(page, 1, 0);
  await page.keyboard.press('Escape');
  await step(page, 100);
  let s = await state(page);
  expect(s.overlay).toBe('pause');
  expect(s.paused).toBe(true);
  const pausedElapsed = s.elapsedMs;
  const pausedX = s.player!.x;

  await step(page, 1000);
  s = await state(page);
  expect(s.elapsedMs).toBe(pausedElapsed);
  expect(s.player!.x).toBe(pausedX);
  expect(s.overlay).toBe('pause');

  await page.keyboard.press('Escape');
  await step(page, 100);
  const resumedElapsed = (await state(page)).elapsedMs;
  await step(page, 1000);
  s = await state(page);
  expect(s.elapsedMs).toBe(resumedElapsed + 1000);
  expect(s.overlay).toBeNull();
  expect(s.paused).toBe(false);
  expect(s.player!.x).toBeGreaterThan(pausedX);
  expect(errors).toEqual([]);
});

test('AC-5: pausing and resuming repeatedly keeps working', async ({ page }) => {
  await open(page);
  for (let round = 0; round < 3; round++) {
    await step(page, 100);
    await page.keyboard.press('Escape');
    await step(page, 100);
    expect((await state(page)).overlay).toBe('pause');
    await expectFrozen(page);
    await page.keyboard.press('Escape');
    await step(page, 100);
    expect((await state(page)).overlay).toBeNull();
  }
});

test('AC-5: two Escape presses before a step pause once and do not throw', async ({ page }) => {
  const errors = collectErrors(page);
  await open(page);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await step(page, 100);
  expect((await state(page)).overlay).toBe('pause');
  await expectFrozen(page);
  expect(errors).toEqual([]);
});

test('AC-5: window blur pauses, focus does not resume, Escape does', async ({ page }) => {
  await open(page);
  await step(page, 100);
  await blur(page);
  await step(page, 100);
  let s = await state(page);
  expect(s.overlay).toBe('pause');
  expect(s.paused).toBe(true);

  await focus(page);
  await step(page, 1000);
  s = await state(page);
  expect(s.overlay).toBe('pause');
  await expectFrozen(page);

  const pausedElapsed = (await state(page)).elapsedMs;
  await page.keyboard.press('Escape');
  await step(page, 100);
  s = await state(page);
  expect(s.overlay).toBeNull();
  expect(s.paused).toBe(false);
  expect(s.elapsedMs).toBeGreaterThan(pausedElapsed);
});

test('AC-5: a hidden tab pauses, becoming visible does not resume, Escape does', async ({
  page,
}) => {
  await open(page);
  await step(page, 100);
  await setHidden(page, true);
  await step(page, 100);
  expect((await state(page)).overlay).toBe('pause');

  await setHidden(page, false);
  await step(page, 1000);
  expect((await state(page)).overlay).toBe('pause');
  await expectFrozen(page);

  await page.keyboard.press('Escape');
  await step(page, 100);
  const s = await state(page);
  expect(s.overlay).toBeNull();
  expect(s.paused).toBe(false);
});

test('AC-5: blur while already paused by Escape changes nothing', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Escape');
  await step(page, 100);
  await blur(page);
  await step(page, 100);
  expect((await state(page)).overlay).toBe('pause');
  await page.keyboard.press('Escape');
  await step(page, 100);
  expect((await state(page)).overlay).toBeNull();
});

test('AC-5: Escape and blur are ignored while the level-up overlay is open', async ({ page }) => {
  const errors = collectErrors(page);
  await open(page);
  await grantXp(page, 5);
  await step(page, 100);
  expect((await state(page)).overlay).toBe('levelUp');
  const elapsed = (await state(page)).elapsedMs;

  await page.keyboard.press('Escape');
  await step(page, 100);
  expect((await state(page)).overlay).toBe('levelUp');
  await blur(page);
  await step(page, 100);
  let s = await state(page);
  expect(s.overlay).toBe('levelUp');
  expect(s.elapsedMs).toBe(elapsed);

  await pickFireBolt(page);
  await step(page, 1000);
  s = await state(page);
  expect(s.overlay).toBeNull();
  expect(s.paused).toBe(false);
  expect(s.elapsedMs).toBe(elapsed + 1000);
  expect(errors).toEqual([]);
});

test('AC-5: Escape pressed in the same frame window as a level-up does not leave a pause overlay', async ({
  page,
}) => {
  await open(page);
  await grantXp(page, 5);
  await page.keyboard.press('Escape');
  await step(page, 100);
  expect((await state(page)).overlay).toBe('levelUp');
  await pickFireBolt(page);
  await step(page, 100);
  const s = await state(page);
  expect(s.overlay).toBeNull();
  expect(s.paused).toBe(false);
});

test('AC-5: XP granted while Escape-paused opens the level-up after the resume', async ({
  page,
}) => {
  await open(page);
  await page.keyboard.press('Escape');
  await step(page, 100);
  await grantXp(page, 5);
  await step(page, 100);
  expect((await state(page)).overlay).toBe('pause');
  await page.keyboard.press('Escape');
  await step(page, 100);
  const s = await state(page);
  expect(s.overlay).toBe('levelUp');
  expect(s.level).toBe(2);
});

test('AC-5: after GameOver Escape and blur do nothing and Enter still restarts', async ({
  page,
}) => {
  await open(page);
  await setSkills(page, false);
  await setInvincible(page, false);
  await spawn(page, 'walker', 1, { x: 0, y: 0 });
  await step(page, 7000);
  expect((await state(page)).scene).toBe('GameOver');

  await page.keyboard.press('Escape');
  await blur(page);
  await step(page, 100);
  let s = await state(page);
  expect(s.scene).toBe('GameOver');
  expect(s.overlay).toBeNull();
  expect(s.paused).toBe(false);

  await page.keyboard.press('Enter');
  await step(page, 100);
  s = await state(page);
  expect(s.scene).toBe('Game');
  expect(s.overlay).toBeNull();
});

test('AC-5: a pause from the previous run does not leak into the restarted run', async ({
  page,
}) => {
  await open(page);
  await setSkills(page, false);
  await setInvincible(page, false);
  await spawn(page, 'walker', 1, { x: 0, y: 0 });
  await step(page, 7000);
  await page.keyboard.press('Enter');
  await step(page, 100);
  // Pause works again in the new run, so the old pause state was not reused.
  await page.keyboard.press('Escape');
  await step(page, 100);
  expect((await state(page)).overlay).toBe('pause');
  await page.keyboard.press('Escape');
  await step(page, 100);
  expect((await state(page)).overlay).toBeNull();
});

/** Dispatches an OS key-repeat keydown (repeat: true) to the window, where Phaser listens. */
const repeatKeydown = (page: Page, key: string, code: string, keyCode: number) =>
  page.evaluate(
    ({ key, code, keyCode }) => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key, code, keyCode, repeat: true, bubbles: true }),
      );
    },
    { key, code, keyCode },
  );

test('Review: holding key 1 on the level-up overlay spends exactly one pick', async ({ page }) => {
  await open(page);
  await grantXp(page, totalXpToReach(5));
  await step(page, 100);
  expect((await state(page)).overlay).toBe('levelUp');

  await page.keyboard.down('1');
  await step(page, 100);
  await repeatKeydown(page, '1', 'Digit1', 49);
  await step(page, 100);
  await repeatKeydown(page, '1', 'Digit1', 49);
  await step(page, 100);
  await page.keyboard.up('1');
  await step(page, 100);

  // 4 level-ups were pending and exactly one was answered, so 3 picks remain.
  expect((await state(page)).overlay).toBe('levelUp');
  for (let pick = 0; pick < 3; pick++) {
    await pickUpgrade(page, 0);
    await step(page, 100);
  }
  const s = await state(page);
  expect(s.overlay).toBeNull();
  expect(s.paused).toBe(false);
});

test('Review: holding Escape does not toggle the pause overlay', async ({ page }) => {
  await open(page);
  await page.keyboard.down('Escape');
  await step(page, 100);
  expect((await state(page)).overlay).toBe('pause');

  await repeatKeydown(page, 'Escape', 'Escape', 27);
  await step(page, 100);
  expect((await state(page)).overlay).toBe('pause');
  await repeatKeydown(page, 'Escape', 'Escape', 27);
  await step(page, 100);
  expect((await state(page)).overlay).toBe('pause');

  await page.keyboard.up('Escape');
  await page.keyboard.press('Escape');
  await step(page, 100);
  expect((await state(page)).overlay).toBeNull();
});
