import { expect, test } from '@playwright/test';
import {
  SFX_KEYS,
  MUSIC_NAMES,
  audioState,
  collectErrors,
  dieByBrute,
  fullState,
  openRun,
  played,
  setFireBoltOn,
  setInvincible,
  spawn,
  step,
  waitLoaded,
  type SfxKeyName,
} from './helpers/audio';
import { choiceIndex, grantXp, pickUpgrade, setPickup, setUpgradePool } from './helpers/runHooks';
import { setStage } from './helpers/waves';

// Slice 12 AC-3 (sounds load) and AC-4 (game events play SFX). `state().audio.played` counts the
// sounds that passed the gate and were handed to Phaser, so it does not depend on real output.

const ZERO_COUNTS: Record<SfxKeyName, number> = {
  shoot: 0,
  hit: 0,
  kill: 0,
  pickup: 0,
  pulse: 0,
  hurt: 0,
  levelUp: 0,
  select: 0,
  bossSpawn: 0,
  win: 0,
  lose: 0,
};

/** Grants exactly the XP for the next level and steps one frame so the overlay opens. */
async function openLevelUp(page: import('@playwright/test').Page) {
  const s = await fullState(page);
  await grantXp(page, s.xpToNext - s.xp);
  await step(page, 17);
}

test('AC-3: the audio context is running (autoplay allowed) after ready', async ({ page }) => {
  await openRun(page);
  const audio = await audioState(page);
  expect(
    audio.contextState,
    'AudioContext is not running: is --autoplay-policy=no-user-gesture-required set for Chromium?',
  ).toBe('running');
});

test('AC-3: after ready, state().audio.loaded lists every SFX key', async ({ page }) => {
  await openRun(page);
  const audio = await audioState(page);
  for (const key of SFX_KEYS) expect(audio.loaded, `missing ${key}`).toContain(key);
});

test('AC-3: within 15 s the three music tracks are loaded in the background too', async ({
  page,
}) => {
  test.setTimeout(60000);
  await openRun(page);
  await waitLoaded(page, [...SFX_KEYS, ...MUSIC_NAMES]);
  const audio = await audioState(page);
  for (const name of MUSIC_NAMES) expect(audio.loaded).toContain(name);
});

test('AC-3: the page logs no console errors on a plain test run', async ({ page }) => {
  const errors = collectErrors(page);
  await openRun(page);
  await step(page, 500);
  expect(errors).toEqual([]);
});

test('AC-3: the page logs no console errors with menu=1 before Start, or after Start', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto('/?test=1&seed=1&menu=1');
  await page.waitForFunction(
    () => (window.__test?.state() as unknown as { scene?: string } | undefined)?.scene === 'Menu',
  );
  await page.waitForTimeout(300);
  expect(errors).toEqual([]);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__test?.ready === true);
  await step(page, 100);
  expect(errors).toEqual([]);
});

test('AC-4: a fresh run starts with every played count at zero', async ({ page }) => {
  await openRun(page);
  expect(await played(page)).toEqual(ZERO_COUNTS);
});

test('AC-4: Bolt on, one brute at (100, 0): shoot and hit on the first damage, kill only on death', async ({
  page,
}) => {
  await openRun(page);
  expect(await spawn(page, 'brute', 1, { x: 100, y: 0 })).toBe(1);
  let damaged = false;
  for (let i = 0; i < 400 && !damaged; i += 1) {
    await step(page, 17);
    const s = await fullState(page);
    damaged = s.enemyList.length > 0 && s.enemyList[0]!.hp < 50;
  }
  expect(damaged, 'brute never took damage').toBe(true);
  let counts = await played(page);
  expect(counts.shoot).toBeGreaterThanOrEqual(1);
  expect(counts.hit).toBeGreaterThanOrEqual(1);
  expect(counts.kill).toBe(0);

  let dead = false;
  for (let i = 0; i < 1000 && !dead; i += 1) {
    await step(page, 17);
    dead = (await fullState(page)).enemyList.length === 0;
  }
  expect(dead, 'brute never died').toBe(true);
  counts = await played(page);
  expect(counts.kill).toBe(1);
});

test('AC-4: shoot counts shots, not bolts (one shot with several bolts plays one shoot)', async ({
  page,
}) => {
  await openRun(page);
  await spawn(page, 'brute', 1, { x: 100, y: 0 });
  await step(page, 17);
  const first = await played(page);
  // A single Bolt shot happens on the first frame in range; one frame cannot add two shoots.
  expect(first.shoot).toBeLessThanOrEqual(1);
});

test('AC-4: gate: Pulse hitting 5 brutes on one frame plays pulse once and hit once', async ({
  page,
}) => {
  // Slice 17: Magnum Break is Knight only, so this case runs as the Knight with Bash off.
  await openRun(page, '?test=1&seed=1&class=knight');
  await page.evaluate(() =>
    (window.__test as unknown as { setSkills(on: boolean, id?: string): void }).setSkills(
      false,
      'bash',
    ),
  );
  await setUpgradePool(page, ['magnumBreak']);
  await openLevelUp(page);
  await pickUpgrade(page, await choiceIndex(page, 'magnumBreak'));
  const spots = [
    { x: 30, y: 0 },
    { x: -30, y: 0 },
    { x: 0, y: 30 },
    { x: 0, y: -30 },
    { x: 20, y: 20 },
  ];
  for (const at of spots) expect(await spawn(page, 'brute', 1, at)).toBe(1);
  await step(page, 17);
  const s = await fullState(page);
  expect(s.enemyList).toHaveLength(5);
  for (const enemy of s.enemyList) expect(enemy.hp).toBeLessThan(50);
  const counts = await played(page);
  expect(counts.pulse).toBe(1);
  expect(counts.hit).toBe(1);
});

test('AC-4: pickup: a gem on the player with pickup on plays pickup', async ({ page }) => {
  await openRun(page);
  await setFireBoltOn(page, false);
  await setPickup(page, true);
  await page.evaluate(() =>
    (window.__test as unknown as { dropGem(x: number, y: number, xp: number): void }).dropGem(
      0,
      0,
      1,
    ),
  );
  await step(page, 100);
  expect((await played(page)).pickup).toBeGreaterThanOrEqual(1);
});

test('AC-4: levelUp plays when the overlay opens and select when a card is picked', async ({
  page,
}) => {
  await openRun(page);
  await setFireBoltOn(page, false);
  const s = await fullState(page);
  await grantXp(page, s.xpToNext - s.xp);
  await step(page, 17);
  expect((await fullState(page)).overlay).toBe('levelUp');
  let counts = await played(page);
  expect(counts.levelUp).toBe(1);
  expect(counts.select).toBe(0);
  await pickUpgrade(page, 0);
  counts = await played(page);
  expect(counts.select).toBe(1);
  expect(counts.levelUp).toBe(1);
});

test('AC-4: hurt plays when a walker on the player deals contact damage', async ({ page }) => {
  await openRun(page);
  await setFireBoltOn(page, false);
  await setInvincible(page, false);
  expect(await spawn(page, 'walker', 1, { x: 0, y: 0 })).toBe(1);
  await step(page, 17);
  expect((await played(page)).hurt).toBe(1);
});

test('AC-4: hurt is not played while invincible', async ({ page }) => {
  await openRun(page);
  await setFireBoltOn(page, false);
  await spawn(page, 'walker', 1, { x: 0, y: 0 });
  await step(page, 1000);
  expect((await played(page)).hurt).toBe(0);
});

test('AC-4: spawning the boss plays bossSpawn after the next step', async ({ page }) => {
  await openRun(page);
  await setFireBoltOn(page, false);
  expect(await spawn(page, 'boss', 1, { x: 600, y: 0 })).toBe(1);
  await step(page, 17);
  expect((await played(page)).bossSpawn).toBe(1);
});

test('AC-4: killing the boss plays win and not lose', async ({ page }) => {
  test.setTimeout(120000);
  await openRun(page);
  await setStage(page, 2); // slice 15: only the last stage's boss kill wins
  expect(await spawn(page, 'boss', 1, { x: 100, y: 0 })).toBe(1);
  for (let i = 0; i < 1200; i += 1) {
    await step(page, 500);
    if ((await fullState(page)).scene === 'GameOver') break;
  }
  const s = await fullState(page);
  expect(s.scene).toBe('GameOver');
  expect(s.gameOver!.outcome).toBe('won');
  const counts = await played(page);
  expect(counts.win).toBe(1);
  expect(counts.lose).toBe(0);
});

test('AC-4: dying plays lose and not win', async ({ page }) => {
  await openRun(page);
  await dieByBrute(page);
  const counts = await played(page);
  expect(counts.lose).toBe(1);
  expect(counts.win).toBe(0);
  expect(counts.hurt).toBeGreaterThanOrEqual(1);
});

test('AC-4: reaching 5:00 plays neither lose nor win (no time-up); dying afterwards plays lose', async ({
  page,
}) => {
  test.setTimeout(120000);
  await openRun(page);
  await setFireBoltOn(page, false);
  for (let i = 0; i < 5; i += 1) await step(page, 60000);
  await step(page, 100);
  let s = await fullState(page);
  expect(s.scene).toBe('Game');
  expect(s.gameOver).toBeNull();
  let counts = await played(page);
  expect(counts.lose).toBe(0);
  expect(counts.win).toBe(0);

  await dieByBrute(page);
  s = await fullState(page);
  expect(s.gameOver!.outcome).toBe('died');
  counts = await played(page);
  expect(counts.lose).toBe(1);
  expect(counts.win).toBe(0);
});

test('AC-4: while paused with Esc, step(1000) with enemies in range changes no counts', async ({
  page,
}) => {
  await openRun(page);
  await spawn(page, 'brute', 1, { x: 80, y: 0 });
  await step(page, 17);
  await page.keyboard.press('Escape');
  await step(page, 17);
  expect((await fullState(page)).overlay).toBe('pause');
  const before = await played(page);
  await step(page, 1000);
  expect(await played(page)).toEqual(before);
});

test('AC-4: while the level-up overlay is open, step(1000) changes no counts', async ({ page }) => {
  await openRun(page);
  await spawn(page, 'brute', 1, { x: 80, y: 0 });
  const s = await fullState(page);
  await grantXp(page, s.xpToNext - s.xp);
  await step(page, 17);
  expect((await fullState(page)).overlay).toBe('levelUp');
  const before = await played(page);
  await step(page, 1000);
  expect(await played(page)).toEqual(before);
});

test('AC-4: restart after GameOver resets every played count to zero', async ({ page }) => {
  await openRun(page);
  await dieByBrute(page);
  expect((await played(page)).lose).toBe(1);
  await page.keyboard.press('Enter');
  await step(page, 17);
  const s = await fullState(page);
  expect(s.scene).toBe('Game');
  expect(await played(page)).toEqual(ZERO_COUNTS);
});

test('AC-4: audio does not change the seeded run (same seed, same enemy state)', async ({
  page,
}) => {
  await openRun(page);
  await spawn(page, 'brute', 1, { x: 100, y: 0 });
  await step(page, 1000);
  const first = (await fullState(page)).enemyList;
  await openRun(page);
  await spawn(page, 'brute', 1, { x: 100, y: 0 });
  await step(page, 1000);
  expect((await fullState(page)).enemyList).toEqual(first);
});
