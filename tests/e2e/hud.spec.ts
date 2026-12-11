import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { takeUpgrade, loadoutState } from './helpers/loadout';
import { open, setInvincible, setPickup, setSkills, spawn, state, step } from './helpers/runHooks';

// Slice 08 AC-2: state().hud (the strings and fractions the HUD shows).

interface HudState {
  time: string;
  hp: string;
  hpFraction: number;
  level: string;
  kills: string;
  skills: string[];
  passives: string[];
  activeSlots: { used: number; cap: number };
  passiveSlots: { used: number; cap: number };
  stage: string;
  bossBar: { visible: boolean; name: string; hpFraction: number; breakFraction: number };
}

const hudOf = (page: Page): Promise<HudState | null> =>
  page.evaluate(() => (window.__test!.state() as unknown as { hud: HudState | null }).hud);

const FRESH_HUD: HudState = {
  time: '0:00',
  hp: 'HP 100/100',
  hpFraction: 1,
  level: 'Lv 1',
  kills: 'Kills 0',
  skills: ['Fire Bolt 1'],
  passives: [],
  activeSlots: { used: 0, cap: 4 },
  passiveSlots: { used: 0, cap: 4 },
  stage: 'Prontera Culvert',
  bossBar: { visible: false, name: '', hpFraction: 0, breakFraction: 0 },
};

test('AC-2: a fresh run shows the full HUD before any step', async ({ page }) => {
  await open(page);
  expect(await hudOf(page)).toEqual(FRESH_HUD);
});

test('AC-2: after 61 s of play (skills off, pickup off) the timer reads 1:01', async ({ page }) => {
  await open(page);
  await setSkills(page, false);
  await setPickup(page, false);
  await step(page, 61000);
  expect((await hudOf(page))!.time).toBe('1:01');
});

test('AC-2: HP text and fraction follow the player after contact damage', async ({ page }) => {
  await open(page);
  await setInvincible(page, false);
  await setSkills(page, false);
  await spawn(page, 'walker', 1, { x: 0, y: 0 });
  await step(page, 17);
  const s = await state(page);
  const hp = s.player!.hp;
  expect(hp).toBeLessThan(100);
  const hud = (await hudOf(page))!;
  expect(hud.hp).toBe(`HP ${Math.max(0, Math.ceil(hp))}/100`);
  expect(hud.hpFraction).toBeCloseTo(hp / 100, 6);
});

test('AC-2: killing a walker with Bolt shows Kills 1', async ({ page }) => {
  await open(page);
  await spawn(page, 'walker', 1, { x: 100, y: 0 });
  await step(page, 2000);
  expect((await state(page)).kills).toBe(1);
  expect((await hudOf(page))!.kills).toBe('Kills 1');
});

test('AC-2: taking Orbit then Might shows both in the loadout lines', async ({ page }) => {
  await open(page);
  await takeUpgrade(page, 'sight');
  await step(page, 100);
  await takeUpgrade(page, 'might');
  await step(page, 100);
  const hud = (await hudOf(page))!;
  expect(hud.skills).toEqual(['Fire Bolt 1', 'Sight 1']);
  expect(hud.passives).toEqual(['Might 1']);
  expect((await loadoutState(page)).passives!.might).toBe(1);
});

test('AC-2: restart after GameOver returns the HUD to the fresh-run values', async ({ page }) => {
  await open(page);
  await takeUpgrade(page, 'sight');
  await step(page, 100);
  await takeUpgrade(page, 'might');
  await step(page, 100);
  await setInvincible(page, false);
  await setSkills(page, false);
  await spawn(page, 'walker', 1, { x: 0, y: 0 });
  await step(page, 7000);
  expect((await state(page)).gameOver).not.toBeNull();
  await page.keyboard.press('Enter');
  await step(page, 100);
  expect((await state(page)).scene).toBe('Game');
  expect(await hudOf(page)).toEqual(FRESH_HUD);
});

test('AC-2: hud is null before ready (menu shown first)', async ({ page }) => {
  await page.goto('/?test=1&seed=1&menu=1');
  await page.waitForFunction(() => window.__test !== undefined);
  expect(await hudOf(page)).toBeNull();
});
