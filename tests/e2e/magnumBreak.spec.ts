import { expect, test } from '@playwright/test';
import { open, setPickup, spawn, state, step } from './helpers/runHooks';
import {
  enemiesOfType,
  setSkillOn,
  takeUpgrade,
  takeUpgradeTimes,
  skillOf,
} from './helpers/loadout';

// Slice 07 AC-4: Pulse. Common setup: Swordman (slice 17: Magnum Break left the Wizard), Bash off, take Pulse.

async function openWithPulse(page: import('@playwright/test').Page): Promise<void> {
  await open(page, '?test=1&seed=1&class=swordman');
  await setSkillOn(page, false, 'bash');
  await takeUpgrade(page, 'magnumBreak');
}

test('AC-4: pulse hits only enemies inside 90 px, then waits out the 2000 ms cooldown', async ({
  page,
}) => {
  await openWithPulse(page);
  await spawn(page, 'brute', 1, { x: 60, y: 0 });
  await spawn(page, 'walker', 1, { x: -300, y: 0 });

  await step(page, 100);
  expect((await enemiesOfType(page, 'brute'))[0]!.hp).toBeCloseTo(38, 6);
  expect((await enemiesOfType(page, 'walker'))[0]!.hp).toBeCloseTo(10, 6);

  await step(page, 1900);
  expect((await enemiesOfType(page, 'brute'))[0]!.hp).toBeCloseTo(38, 6);

  await step(page, 150);
  expect((await enemiesOfType(page, 'brute'))[0]!.hp).toBeCloseTo(26, 6);
  expect((await enemiesOfType(page, 'walker'))[0]!.hp).toBeCloseTo(10, 6);
});

test('AC-4: with no enemy in range there is no pulse and the cooldown stays ready', async ({
  page,
}) => {
  await openWithPulse(page);
  await step(page, 3000);
  await spawn(page, 'brute', 1, { x: 60, y: 0 });
  await step(page, 17);
  expect((await enemiesOfType(page, 'brute'))[0]!.hp).toBeCloseTo(38, 6);
});

test('AC-4: an enemy far outside the radius is never hit while no enemy is in range', async ({
  page,
}) => {
  await openWithPulse(page);
  await spawn(page, 'brute', 1, { x: 500, y: 0 });
  await step(page, 1000);
  expect((await enemiesOfType(page, 'brute'))[0]!.hp).toBeCloseTo(50, 6);
});

test('AC-4: one pulse hits every enemy in range at once', async ({ page }) => {
  await openWithPulse(page);
  await spawn(page, 'brute', 1, { x: 60, y: 0 });
  await spawn(page, 'brute', 1, { x: -60, y: 0 });
  await spawn(page, 'brute', 1, { x: 0, y: 70 });
  await step(page, 100);
  const brutes = await enemiesOfType(page, 'brute');
  expect(brutes).toHaveLength(3);
  for (const brute of brutes) expect(brute.hp).toBeCloseTo(38, 6);
});

test('AC-4: a Pulse kill uses the normal kill path (kills counter and a gem drop)', async ({
  page,
}) => {
  await openWithPulse(page);
  // The kill gem sits within the 100 px pickup radius; keep it on the ground to count it.
  await setPickup(page, false);
  // Walker has 10 HP, one 12-damage pulse kills it.
  await spawn(page, 'walker', 1, { x: 80, y: 0 });
  await step(page, 100);
  const s = await state(page);
  expect(s.kills).toBe(1);
  expect(s.gems!.active).toBe(1);
  expect(s.enemies!.active).toBe(0);
});

test('AC-4: Pulse L5 shows damage 24, range 120 and cooldown 1600 ms in skills', async ({
  page,
}) => {
  await openWithPulse(page);
  await takeUpgradeTimes(page, 'magnumBreak', 4);
  await step(page, 100);
  const pulse = await skillOf(page, 'magnumBreak');
  expect(pulse.level).toBe(5);
  expect(pulse.damage).toBeCloseTo(24, 6);
  expect(pulse.range).toBeCloseTo(120, 6);
  expect(pulse.cooldownMs).toBeCloseTo(1600, 6);
});

test('AC-4: Pulse L5 reaches an enemy 110 px away that L1 would miss', async ({ page }) => {
  await openWithPulse(page);
  await takeUpgradeTimes(page, 'magnumBreak', 4);
  await spawn(page, 'brute', 1, { x: 110, y: 0 });
  await step(page, 100);
  expect((await enemiesOfType(page, 'brute'))[0]!.hp).toBeCloseTo(26, 6);
});

test('AC-4: setSkills(false, "magnumBreak") stops the pulse', async ({ page }) => {
  await openWithPulse(page);
  await setSkillOn(page, false, 'magnumBreak');
  await spawn(page, 'brute', 1, { x: 60, y: 0 });
  await step(page, 500);
  expect((await enemiesOfType(page, 'brute'))[0]!.hp).toBeCloseTo(50, 6);
});
