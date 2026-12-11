import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import {
  pickUpgrade,
  setInvincible,
  setNeutralStats,
  setSkills,
  spawn,
  step,
} from './helpers/runHooks';

// Slice 19 AC-6: the dev start level `?test=1&level=N`. Assertions go through state() only.
// "On the production build without test=1 the parameter is ignored": the e2e server serves dist,
// where a page without test=1 shows Click to begin and the menu and has no window.__test, so there
// is nothing to read the level from. That rule is covered by the unit tests of startLevelFromUrl
// (devBuild false, no test=1); here a page without test=1 is only checked to expose no hooks.

interface StartState {
  scene: string;
  level: number;
  xp: number;
  xpToNext: number;
  paused: boolean;
  elapsedMs: number;
  overlay: 'levelUp' | 'pause' | null;
  hud: { level: string } | null;
  levelUp: { choices: { id: string; level: number }[] } | null;
}

const read = (page: Page): Promise<StartState> =>
  page.evaluate(() => window.__test!.state() as unknown as StartState);

async function openAtLevel(page: Page, level: string): Promise<void> {
  await page.goto(`/?test=1&seed=1&class=knight&level=${level}`);
  await page.waitForFunction(() => window.__test?.ready === true);
  await setNeutralStats(page); // slice 43: pre-slice Knight numbers
}

/** Answers level-ups with card 0 until none is open; returns how many it answered. */
async function resolveAll(page: Page): Promise<number> {
  let answered = 0;
  for (let guard = 0; guard < 100; guard++) {
    if ((await read(page)).levelUp === null) return answered;
    await pickUpgrade(page, 0);
    answered++;
  }
  throw new Error('level-ups never ran out');
}

test('AC-6: level=12 starts at level 12 with the level-up overlay open at once, XP toward the next level 0', async ({
  page,
}) => {
  await openAtLevel(page, '12');
  const s = await read(page);
  expect(s.level).toBe(12);
  expect(s.xp).toBe(0);
  expect(s.overlay).toBe('levelUp');
  expect(s.paused).toBe(true);
  expect(s.levelUp).not.toBeNull();
  expect(s.levelUp!.choices).toHaveLength(3);
  expect(s.hud!.level).toBe('Lv 12');
});

test('AC-6: level=12 queues 11 level-ups: exactly 11 picks close the overlay, the run is then at level 12 with 0 XP', async ({
  page,
}) => {
  await openAtLevel(page, '12');
  expect(await resolveAll(page)).toBe(11);
  await step(page, 100);
  const s = await read(page);
  expect(s.levelUp).toBeNull();
  expect(s.overlay).toBeNull();
  expect(s.level).toBe(12);
  expect(s.xp).toBe(0);
});

test('AC-6: level=2 (lower bound) queues one level-up; level=30 (upper bound) queues 29', async ({
  page,
}) => {
  await openAtLevel(page, '2');
  expect((await read(page)).level).toBe(2);
  expect(await resolveAll(page)).toBe(1);

  await openAtLevel(page, '30');
  expect((await read(page)).level).toBe(30);
  expect(await resolveAll(page)).toBe(29);
});

test('AC-6: no step is needed for the overlay to open (open before the first step, run clock at 0)', async ({
  page,
}) => {
  await openAtLevel(page, '5');
  const s = await read(page);
  expect(s.overlay).toBe('levelUp');
  expect(s.elapsedMs).toBe(0);
});

test('AC-6: the run clock does not advance while the start-level overlay is open', async ({
  page,
}) => {
  await openAtLevel(page, '5');
  await step(page, 500);
  expect((await read(page)).elapsedMs).toBe(0);
});

test('AC-6: values outside 2..100 or not integers are ignored (level 1, no overlay)', async ({
  page,
}) => {
  for (const bad of ['1', '0', '101', '1000', '-5', '3.5', 'abc', '', '1e1']) {
    await openAtLevel(page, bad);
    const s = await read(page);
    expect(s.level, `level=${bad}`).toBe(1);
    expect(s.overlay, `level=${bad}`).toBeNull();
    expect(s.levelUp, `level=${bad}`).toBeNull();
  }
});

test('AC-6: without the level parameter the run starts at level 1', async ({ page }) => {
  await page.goto('/?test=1&seed=1&class=knight');
  await page.waitForFunction(() => window.__test?.ready === true);
  const s = await read(page);
  expect(s.level).toBe(1);
  expect(s.overlay).toBeNull();
});

test('AC-6: the first cards are rolled at run start, so a later setUpgradePool only affects the cards rolled after it', async ({
  page,
}) => {
  await openAtLevel(page, '4');
  const first = (await read(page)).levelUp!.choices;
  await page.evaluate(() => window.__test!.setUpgradePool(['bash']));
  // The open set is unchanged by the pool.
  expect((await read(page)).levelUp!.choices).toEqual(first);
  await pickUpgrade(page, 0);
  // The next set is rolled after the pool was set: only Bash or Heal.
  const second = (await read(page)).levelUp!.choices;
  for (const choice of second) expect(['bash', 'heal']).toContain(choice.id);
});

test('AC-6: a restart in the same page load starts at level N again with the overlay open', async ({
  page,
}) => {
  await openAtLevel(page, '6');
  await setInvincible(page, true);
  expect(await resolveAll(page)).toBe(5);
  await step(page, 100);

  // Die: no skills, no invincibility, a brute on the player.
  await setSkills(page, false);
  await setInvincible(page, false);
  expect(await spawn(page, 'brute', 1, { x: 0, y: 0 })).toBe(1);
  let scene = '';
  for (let chunk = 0; chunk < 300 && scene !== 'GameOver'; chunk++) {
    await step(page, 100);
    scene = (await read(page)).scene;
  }
  expect(scene).toBe('GameOver');

  await page.keyboard.press('Enter');
  await step(page, 100);
  const s = await read(page);
  expect(s.scene).toBe('Game');
  expect(s.level).toBe(6);
  expect(s.xp).toBe(0);
  expect(s.overlay).toBe('levelUp');
  expect(await resolveAll(page)).toBe(5);
});

test('AC-6: without test=1 the production build exposes no test API, so level= has no hook to act through', async ({
  page,
}) => {
  await page.goto('/?level=15');
  await page.waitForSelector('canvas');
  const hasHooks = await page.evaluate(() => window.__test !== undefined);
  expect(hasHooks).toBe(false);
});
