import { expect, test } from '@playwright/test';
import { open, setPickup, setWeapons, spawn, state, step } from './helpers/runHooks';
import {
  angleAround,
  distanceFrom,
  enemiesOfType,
  setWeaponOn,
  loadoutState,
  takeUpgrade,
  takeUpgradeTimes,
  turnedBy,
} from './helpers/loadout';

// Slice 07 AC-3: Orbit. Common setup: Bolt off, take Orbit.

async function openWithOrbit(page: import('@playwright/test').Page): Promise<void> {
  await open(page);
  await setWeaponOn(page, false, 'bolt');
  await takeUpgrade(page, 'orbit');
}

test('AC-3: L1 has one blade 70 px from the player that turns 90 degrees per 500 ms', async ({
  page,
}) => {
  await openWithOrbit(page);
  await step(page, 100);
  let s = await loadoutState(page);
  expect(s.orbitBlades).toHaveLength(1);
  const center = { x: s.player!.x, y: s.player!.y };
  expect(Math.abs(distanceFrom(center, s.orbitBlades[0]!) - 70)).toBeLessThanOrEqual(0.5);
  const before = angleAround(center, s.orbitBlades[0]!);

  await step(page, 500);
  s = await loadoutState(page);
  const after = angleAround(center, s.orbitBlades[0]!);
  expect(Math.abs(turnedBy(before, after) - 90)).toBeLessThanOrEqual(3);
});

test('AC-3: L2 has two blades 180 degrees apart', async ({ page }) => {
  await openWithOrbit(page);
  await takeUpgrade(page, 'orbit');
  await step(page, 100);
  const s = await loadoutState(page);
  expect(s.orbitBlades).toHaveLength(2);
  const center = { x: s.player!.x, y: s.player!.y };
  const apart = turnedBy(
    angleAround(center, s.orbitBlades[0]!),
    angleAround(center, s.orbitBlades[1]!),
  );
  expect(Math.abs(apart - 180)).toBeLessThanOrEqual(1);
});

test('AC-3: L4 has three blades 120 degrees apart', async ({ page }) => {
  await openWithOrbit(page);
  await takeUpgradeTimes(page, 'orbit', 3);
  await step(page, 100);
  const s = await loadoutState(page);
  expect(s.orbitBlades).toHaveLength(3);
  const center = { x: s.player!.x, y: s.player!.y };
  const [a, b, c] = s.orbitBlades.map((blade) => angleAround(center, blade));
  expect(Math.abs(turnedBy(a!, b!) - 120)).toBeLessThanOrEqual(1);
  expect(Math.abs(turnedBy(b!, c!) - 120)).toBeLessThanOrEqual(1);
  expect(Math.abs(turnedBy(c!, a!) - 120)).toBeLessThanOrEqual(1);
});

test('AC-3: L5 radius is 90 px and the turn is 112.5 degrees per 500 ms', async ({ page }) => {
  await openWithOrbit(page);
  await takeUpgradeTimes(page, 'orbit', 4);
  await step(page, 100);
  let s = await loadoutState(page);
  expect(s.weapons.find((w) => w.id === 'orbit')).toMatchObject({
    level: 5,
    count: 3,
    range: 90,
    damage: 12,
  });
  expect(s.weapons.find((w) => w.id === 'orbit')!.speed).toBeCloseTo(225, 6);
  const center = { x: s.player!.x, y: s.player!.y };
  expect(s.orbitBlades).toHaveLength(3);
  for (const blade of s.orbitBlades) {
    expect(Math.abs(distanceFrom(center, blade) - 90)).toBeLessThanOrEqual(0.5);
  }
  const before = angleAround(center, s.orbitBlades[0]!);
  await step(page, 500);
  s = await loadoutState(page);
  const after = angleAround(center, s.orbitBlades[0]!);
  expect(Math.abs(turnedBy(before, after) - 112.5)).toBeLessThanOrEqual(3);
});

test('AC-3: a walker on the blade path takes exactly one 8-damage hit, not a second one 2 s later', async ({
  page,
}) => {
  await openWithOrbit(page);
  // Right after taking Orbit (phase 0, blade at +x): no step has run yet.
  expect(await spawn(page, 'walker', 1, { x: 70, y: 0 })).toBe(1);
  await step(page, 100);
  let walkers = await enemiesOfType(page, 'walker');
  expect(walkers).toHaveLength(1);
  expect(walkers[0]!.hp).toBeCloseTo(2, 6);

  await step(page, 2000);
  walkers = await enemiesOfType(page, 'walker');
  expect(walkers).toHaveLength(1);
  expect(walkers[0]!.hp).toBeCloseTo(2, 6);
});

test('AC-3: an Orbit kill uses the normal kill path (kills counter and a gem drop)', async ({
  page,
}) => {
  await openWithOrbit(page);
  // The kill gem sits within the 100 px pickup radius; keep it on the ground to count it.
  await setPickup(page, false);
  // Swarmer has 6 HP, one 8-damage hit kills it.
  expect(await spawn(page, 'swarmer', 1, { x: 70, y: 0 })).toBe(1);
  await step(page, 100);
  const s = await state(page);
  expect(s.kills).toBe(1);
  expect(s.gems!.active).toBe(1);
  expect(s.enemies!.active).toBe(0);
});

test('AC-3: setWeapons(false, "orbit") hides the blades and stops damage; turning it on shows them again', async ({
  page,
}) => {
  await openWithOrbit(page);
  await spawn(page, 'walker', 1, { x: 70, y: 0 });
  await setWeaponOn(page, false, 'orbit');
  await step(page, 17);
  let s = await loadoutState(page);
  expect(s.orbitBlades).toEqual([]);
  expect(s.enemyList[0]!.hp).toBe(10);

  await setWeaponOn(page, true, 'orbit');
  await step(page, 17);
  s = await loadoutState(page);
  expect(s.orbitBlades).toHaveLength(1);
});

test('AC-3: the global setWeapons(false) turns Orbit off the same way', async ({ page }) => {
  await openWithOrbit(page);
  await setWeapons(page, false);
  await step(page, 17);
  expect((await loadoutState(page)).orbitBlades).toEqual([]);
  await setWeapons(page, true);
  await step(page, 17);
  expect((await loadoutState(page)).orbitBlades).toHaveLength(1);
});

test('AC-3: the blade follows the player when it moves', async ({ page }) => {
  await openWithOrbit(page);
  await step(page, 100);
  await page.evaluate(() =>
    (window.__test as unknown as { setMove(x: number, y: number): void }).setMove(1, 0),
  );
  await step(page, 1000);
  const s = await loadoutState(page);
  expect(s.player!.x).toBeGreaterThan(100);
  const center = { x: s.player!.x, y: s.player!.y };
  // Blades are drawn from the body centre, so they keep their radius while moving (one frame of slack).
  expect(Math.abs(distanceFrom(center, s.orbitBlades[0]!) - 70)).toBeLessThanOrEqual(6);
});
