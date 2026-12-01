import { expect, test } from '@playwright/test';
import { dropGem, open, setMove, state, step } from './helpers/runHooks';
import { setSkillOn, loadoutState, takeUpgrade, skillOf } from './helpers/loadout';

// Slice 07 AC-5: passives. Every passive-derived value is compared with a tolerance.

test('AC-5: Swiftness L1 gives speed 172.8 and moves the player 172.8 px in 1 s', async ({
  page,
}) => {
  await open(page);
  await takeUpgrade(page, 'swiftness');
  let s = await loadoutState(page);
  expect(s.player!.speed).toBeCloseTo(172.8, 2);
  expect(s.passives).toEqual({ swiftness: 1, might: 0, haste: 0, magnet: 0 });

  await step(page, 100);
  const startX = (await loadoutState(page)).player!.x;
  await setMove(page, 1, 0);
  await step(page, 1000);
  s = await loadoutState(page);
  expect(Math.abs(s.player!.x - startX - 172.8)).toBeLessThanOrEqual(1);
});

test('AC-5: Swiftness L5 gives speed 224', async ({ page }) => {
  await open(page);
  for (let i = 0; i < 5; i++) await takeUpgrade(page, 'swiftness');
  const s = await loadoutState(page);
  expect(s.player!.speed).toBeCloseTo(224, 2);
  expect(s.passives!.swiftness).toBe(5);
});

test('AC-5: Might L1 makes Bolt damage 11, and Orbit taken later 8.8', async ({ page }) => {
  await open(page);
  await takeUpgrade(page, 'might');
  expect((await skillOf(page, 'fireBolt')).damage).toBeCloseTo(11, 3);
  await step(page, 100);
  await takeUpgrade(page, 'sight');
  expect((await skillOf(page, 'sight')).damage).toBeCloseTo(8.8, 3);
});

test('AC-5: a second Might pick is level 2 and Bolt damage 12', async ({ page }) => {
  await open(page);
  await takeUpgrade(page, 'might');
  await step(page, 100);
  await takeUpgrade(page, 'might');
  const s = await loadoutState(page);
  expect(s.passives!.might).toBe(2);
  expect(s.skills.find((w) => w.id === 'fireBolt')!.damage).toBeCloseTo(12, 3);
});

test('AC-5: Might applies on top of skill levels (Bolt L3 damage 15 with Might L1 is 16.5)', async ({
  page,
}) => {
  await open(page);
  await takeUpgrade(page, 'might');
  await step(page, 100);
  await takeUpgrade(page, 'fireBolt');
  await step(page, 100);
  await takeUpgrade(page, 'fireBolt');
  const bolt = await skillOf(page, 'fireBolt');
  expect(bolt.level).toBe(3);
  expect(bolt.damage).toBeCloseTo(16.5, 3);
});

test('AC-5: Haste L1 makes Bolt cooldown 736 ms', async ({ page }) => {
  await open(page);
  await takeUpgrade(page, 'haste');
  expect((await skillOf(page, 'fireBolt')).cooldownMs).toBeCloseTo(736, 3);
});

// Was a Knight case (Bash 920, Magnum Break 1840); the Knight has no Haste since 2026-12-01 (owner).
test('AC-5: Haste L1 shortens both the skill owned before it and one taken later (Fire Bolt 736, Sight 460)', async ({
  page,
}) => {
  await open(page);
  await takeUpgrade(page, 'haste');
  expect((await skillOf(page, 'fireBolt')).cooldownMs).toBeCloseTo(736, 3);
  await step(page, 100);
  await takeUpgrade(page, 'sight');
  expect((await skillOf(page, 'sight')).cooldownMs).toBeCloseTo(460, 3);
});

test('AC-5: Haste also shortens Orbit re-hit interval (500 ms becomes 460 ms)', async ({
  page,
}) => {
  await open(page);
  await takeUpgrade(page, 'haste');
  await step(page, 100);
  await takeUpgrade(page, 'sight');
  expect((await skillOf(page, 'sight')).cooldownMs).toBeCloseTo(460, 3);
});

// Was a Knight case on Magnum Break; the Knight has no Haste since 2026-12-01 (owner).
test('AC-5: Haste applies to a skill already owned when taken after it', async ({ page }) => {
  await open(page);
  await takeUpgrade(page, 'sight');
  expect((await skillOf(page, 'sight')).cooldownMs).toBeCloseTo(500, 3);
  await step(page, 100);
  await takeUpgrade(page, 'haste');
  expect((await skillOf(page, 'sight')).cooldownMs).toBeCloseTo(460, 3);
});

test('AC-5: Magnet L1 gives pickup radius 130 and collects a gem 115 px away', async ({ page }) => {
  await open(page);
  await setSkillOn(page, false, 'fireBolt');
  await takeUpgrade(page, 'magnet');
  expect((await loadoutState(page)).pickupRadius).toBeCloseTo(130, 2);
  await step(page, 100);
  await dropGem(page, 115, 0, 1);
  await step(page, 500);
  expect((await state(page)).gems!.active).toBe(0);
});

test('AC-5: control without Magnet leaves a gem 115 px away on the ground', async ({ page }) => {
  await open(page);
  await setSkillOn(page, false, 'fireBolt');
  expect((await loadoutState(page)).pickupRadius).toBeCloseTo(100, 2);
  await dropGem(page, 115, 0, 1);
  await step(page, 500);
  expect((await state(page)).gems!.active).toBe(1);
});

test('AC-5: passive levels start at 0 and are reported in state().passives', async ({ page }) => {
  await open(page);
  expect((await loadoutState(page)).passives).toEqual({
    swiftness: 0,
    might: 0,
    haste: 0,
    magnet: 0,
  });
  await takeUpgrade(page, 'magnet');
  expect((await loadoutState(page)).passives).toEqual({
    swiftness: 0,
    might: 0,
    haste: 0,
    magnet: 1,
  });
});

test('AC-5: a passive at max level is not offered again', async ({ page }) => {
  await open(page);
  for (let i = 0; i < 5; i++) await takeUpgrade(page, 'might');
  await step(page, 100);
  expect((await loadoutState(page)).passives!.might).toBe(5);
  const s = await loadoutState(page);
  expect(s.skills.find((w) => w.id === 'fireBolt')!.damage).toBeCloseTo(15, 3);
  await page.evaluate(() => {
    (window.__test as unknown as { setUpgradePool(ids: string[]): void }).setUpgradePool(['might']);
    window.__test!.grantXp(window.__test!.state().xpToNext - window.__test!.state().xp);
  });
  await step(page, 100);
  const choices = (await loadoutState(page)).levelUp!.choices;
  expect(choices.every((c) => c.id === 'heal')).toBe(true);
});
