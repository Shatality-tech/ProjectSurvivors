import { expect, test, type Page } from '@playwright/test';
import {
  MUSIC_NAMES,
  MUSIC_VOLUME,
  audioState,
  dieByBrute,
  fullState,
  openRun,
  setFireBoltOn,
  spawn,
  step,
  stepUntilGameOver,
  waitLoaded,
  type MusicName,
} from './helpers/audio';
import { grantXp, setInvincible } from './helpers/runHooks';
import { setStage } from './helpers/waves';

// Slice 12 AC-5: music flow. Fades run on game steps (FRAME_MS under step()), so timings are exact
// up to one frame. Real-time waits only: before ready (menu) and for background loading.

test.describe.configure({ timeout: 90000 });

const SQUARED = MUSIC_VOLUME * MUSIC_VOLUME;

const music = async (page: Page) => (await audioState(page)).music;
const volumeOf = async (page: Page, name: MusicName) => (await music(page)).tracks[name].volume;

/** menu.volume^2 + battle.volume^2 style equal-power check, within 2 %. */
function expectEqualPower(a: number, b: number): void {
  expect(a * a + b * b).toBeGreaterThan(SQUARED * 0.98);
  expect(a * a + b * b).toBeLessThan(SQUARED * 1.02);
}

/** Plain run with battle fully faded in (waits for load, then steps past the 2.5 s fade). */
async function openFullBattle(page: Page): Promise<void> {
  await openRun(page);
  await waitLoaded(page, ['battle', 'boss']);
  await step(page, 2600);
  expect(await volumeOf(page, 'battle')).toBeCloseTo(MUSIC_VOLUME, 2);
}

async function openMenuAndWaitForTown(page: Page): Promise<void> {
  await page.goto('/?test=1&seed=1&menu=1');
  await page.waitForFunction(
    () => {
      const a = (window.__test?.state() as unknown as { audio?: { loaded: string[] } })?.audio;
      return a !== undefined && a !== null && a.loaded.includes('menu');
    },
    undefined,
    { timeout: 15000 },
  );
  await page.waitForFunction(
    () => {
      const a = (
        window.__test?.state() as unknown as {
          audio?: { music: { current: string | null; fading: boolean } };
        }
      )?.audio;
      return a?.music.current === 'menu' && a.music.fading === false;
    },
    undefined,
    { timeout: 15000 },
  );
}

test('AC-5: menu: town is current, playing at 0.35 and not fading; the others are silent', async ({
  page,
}) => {
  await openMenuAndWaitForTown(page);
  const m = await music(page);
  expect(m.current).toBe('menu');
  expect(m.fading).toBe(false);
  expect(m.tracks.menu.playing).toBe(true);
  expect(Math.abs(m.tracks.menu.volume - MUSIC_VOLUME)).toBeLessThanOrEqual(0.01);
  expect(Math.abs(m.tracks.menu.phaserVolume - m.tracks.menu.volume)).toBeLessThanOrEqual(0.01);
  expect(m.tracks.battle.playing).toBe(false);
  expect(m.tracks.boss.playing).toBe(false);
});

test('AC-5: Start crossfades menu to battle (equal power) over 2.5 s', async ({ page }) => {
  await openMenuAndWaitForTown(page);
  await waitLoaded(page, ['battle']);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__test?.ready === true);
  let m = await music(page);
  expect(m.current).toBe('battle');
  expect(m.tracks.menu.playing).toBe(true);
  expect(m.tracks.battle.playing).toBe(true);
  expect(m.tracks.battle.volume).toBeCloseTo(0, 2);

  await step(page, 1250);
  m = await music(page);
  expect(m.tracks.menu.volume).toBeGreaterThan(0.05);
  expect(m.tracks.menu.volume).toBeLessThan(0.34);
  expect(m.tracks.battle.volume).toBeGreaterThan(0.05);
  expect(m.tracks.battle.volume).toBeLessThan(0.34);
  expectEqualPower(m.tracks.menu.volume, m.tracks.battle.volume);
  expect(m.tracks.battle.phaserVolume).toBeCloseTo(m.tracks.battle.volume, 2);

  await step(page, 1267);
  m = await music(page);
  expect(m.tracks.battle.volume).toBeCloseTo(MUSIC_VOLUME, 2);
  expect(m.tracks.menu.playing).toBe(false);
  expect(m.fading).toBe(false);
});

test('AC-5: plain ?test=1 starts with battle fading in from silence, full after step(2517)', async ({
  page,
}) => {
  await openRun(page);
  await waitLoaded(page, ['battle']);
  let m = await music(page);
  expect(m.current).toBe('battle');
  expect(m.tracks.menu.playing).toBe(false);
  await step(page, 2517);
  m = await music(page);
  expect(m.tracks.battle.volume).toBeCloseTo(MUSIC_VOLUME, 2);
  expect(m.tracks.battle.playing).toBe(true);
  expect(m.fading).toBe(false);
});

test('AC-5: boss: the switch happens on the next frame, crossfades over 4 s with equal power', async ({
  page,
}) => {
  await openFullBattle(page);
  await setFireBoltOn(page, false);
  expect(await spawn(page, 'boss', 1, { x: 600, y: 0 })).toBe(1);
  await step(page, 17);
  let m = await music(page);
  expect(m.current).toBe('boss');
  expect(m.tracks.boss.playing).toBe(true);

  await step(page, 2000);
  m = await music(page);
  expect(m.tracks.battle.playing).toBe(true);
  expect(m.tracks.boss.playing).toBe(true);
  expect(m.tracks.battle.volume).toBeGreaterThan(0);
  expect(m.tracks.boss.volume).toBeGreaterThan(0);
  expectEqualPower(m.tracks.battle.volume, m.tracks.boss.volume);

  await step(page, 2100);
  m = await music(page);
  expect(m.tracks.boss.volume).toBeCloseTo(MUSIC_VOLUME, 2);
  expect(m.tracks.battle.playing).toBe(false);
});

test('AC-2 (review): the forest track crossfades in over the battle fade, not the boss fade', async ({
  page,
}) => {
  // Slice 17: a stage track (not menu, not boss) fades with MUSIC_FADES.toBattleMs (2.5 s).
  await openFullBattle(page);
  await waitLoaded(page, ['forest']);
  await setStage(page, 2);
  await step(page, 17);
  let m = await music(page);
  expect(m.current).toBe('forest');
  expect(m.tracks.forest.playing).toBe(true);

  await step(page, 1250);
  m = await music(page);
  expect(m.tracks.battle.volume).toBeGreaterThan(0.05);
  expect(m.tracks.forest.volume).toBeGreaterThan(0.05);
  expectEqualPower(m.tracks.battle.volume, m.tracks.forest.volume);

  await step(page, 1267);
  m = await music(page);
  expect(m.tracks.forest.volume).toBeCloseTo(MUSIC_VOLUME, 2);
  expect(m.tracks.battle.playing).toBe(false);
  expect(m.fading).toBe(false);
});

test('AC-5: the fade continues during level-up (volumes move with the overlay open)', async ({
  page,
}) => {
  await openFullBattle(page);
  await setFireBoltOn(page, false);
  await spawn(page, 'boss', 1, { x: 600, y: 0 });
  await step(page, 1000);
  const s = await fullState(page);
  await grantXp(page, s.xpToNext - s.xp);
  await step(page, 17);
  expect((await fullState(page)).overlay).toBe('levelUp');
  const before = await music(page);
  await step(page, 1000);
  expect((await fullState(page)).overlay).toBe('levelUp');
  const after = await music(page);
  expect(after.tracks.boss.volume).toBeGreaterThan(before.tracks.boss.volume);
  expect(after.tracks.battle.volume).toBeLessThan(before.tracks.battle.volume);
});

test('AC-5: the fade also continues under the Esc pause', async ({ page }) => {
  await openFullBattle(page);
  await setFireBoltOn(page, false);
  await spawn(page, 'boss', 1, { x: 600, y: 0 });
  await step(page, 500);
  await page.keyboard.press('Escape');
  await step(page, 17);
  expect((await fullState(page)).overlay).toBe('pause');
  const before = await music(page);
  await step(page, 1000);
  const after = await music(page);
  expect(after.tracks.boss.volume).toBeGreaterThan(before.tracks.boss.volume);
});

test('AC-5: dying mid boss-crossfade: current null, volumes keep > 0, never rise, all stopped after 1.5 s', async ({
  page,
}) => {
  await openFullBattle(page);
  await setFireBoltOn(page, false);
  await setInvincible(page, false);
  expect(await spawn(page, 'boss', 1, { x: 0, y: 0 })).toBe(1);
  await stepUntilGameOver(page, 100, 100);

  let m = await music(page);
  expect(m.current).toBeNull();
  expect(m.tracks.battle.volume).toBeGreaterThan(0);
  expect(m.tracks.boss.volume).toBeGreaterThan(0);

  let previous = { battle: m.tracks.battle.volume, boss: m.tracks.boss.volume };
  for (let i = 0; i < 15; i += 1) {
    await step(page, 100);
    m = await music(page);
    expect(m.tracks.battle.volume).toBeLessThanOrEqual(previous.battle + 1e-9);
    expect(m.tracks.boss.volume).toBeLessThanOrEqual(previous.boss + 1e-9);
    previous = { battle: m.tracks.battle.volume, boss: m.tracks.boss.volume };
  }
  await step(page, 17);
  m = await music(page);
  for (const name of MUSIC_NAMES) expect(m.tracks[name].playing, name).toBe(false);
});

test('AC-5: run end from full battle: all tracks stopped 1.5 s plus a frame after GameOver', async ({
  page,
}) => {
  await openFullBattle(page);
  await dieByBrute(page, 100);
  let m = await music(page);
  expect(m.current).toBeNull();
  await step(page, 1517);
  m = await music(page);
  for (const name of MUSIC_NAMES) expect(m.tracks[name].playing, name).toBe(false);
});

test('AC-5: restart after the fade-out: battle is current again and fades in from its start', async ({
  page,
}) => {
  await openFullBattle(page);
  await dieByBrute(page, 100);
  await step(page, 1617);
  await page.keyboard.press('Enter');
  await step(page, 17);
  expect((await fullState(page)).scene).toBe('Game');
  let m = await music(page);
  expect(m.current).toBe('battle');
  expect(m.tracks.battle.playing).toBe(true);
  expect(m.tracks.battle.volume).toBeLessThan(0.05);
  await step(page, 2600);
  m = await music(page);
  expect(m.tracks.battle.volume).toBeCloseTo(MUSIC_VOLUME, 2);
});

test('AC-5: restart 0.5 s into the fade-out: battle does not jump and rises to 0.35', async ({
  page,
}) => {
  await openFullBattle(page);
  await dieByBrute(page, 50);
  await step(page, 500);
  const before = (await music(page)).tracks.battle.volume;
  expect(before).toBeGreaterThan(0);
  expect(before).toBeLessThan(MUSIC_VOLUME);
  await page.keyboard.press('Enter');
  await step(page, 17);
  expect((await fullState(page)).scene).toBe('Game');
  const first = (await music(page)).tracks.battle.volume;
  expect(first).toBeGreaterThanOrEqual(before - 1e-9);
  await step(page, 2600);
  expect((await music(page)).tracks.battle.volume).toBeCloseTo(MUSIC_VOLUME, 2);
});

test('AC-5: the volume the director set matches what Phaser was given (phaserVolume)', async ({
  page,
}) => {
  await openFullBattle(page);
  const m = await music(page);
  expect(Math.abs(m.tracks.battle.phaserVolume - m.tracks.battle.volume)).toBeLessThanOrEqual(0.01);
});
