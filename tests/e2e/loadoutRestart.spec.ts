import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import {
  collectErrors,
  open,
  setInvincible,
  setSkills,
  spawn,
  state,
  step,
} from './helpers/runHooks';
import { loadoutState, takeUpgrade } from './helpers/loadout';

// Slice 07 AC-6: restart resets the loadout (skills, passives, speed, pickup radius, blades).

/** Ends the run: global skills off (so Bolt cannot kill the brute first), a brute on the player. */
async function dieOnce(page: Page): Promise<void> {
  await setSkills(page, false);
  await setInvincible(page, false);
  await spawn(page, 'brute', 1, { x: 0, y: 0 });
  for (let i = 0; i < 40; i++) {
    await step(page, 500);
    if ((await state(page)).scene === 'GameOver') return;
  }
  throw new Error('run did not end');
}

async function expectBaseline(page: Page): Promise<void> {
  const s = await loadoutState(page);
  expect(s.scene).toBe('Game');
  expect(s.skills).toHaveLength(1);
  expect(s.skills[0]).toMatchObject({ id: 'fireBolt', level: 1, damage: 10 });
  expect(s.passives).toEqual({ swiftness: 0, might: 0, haste: 0, magnet: 0 });
  expect(s.player!.speed).toBeCloseTo(160, 3);
  expect(s.pickupRadius).toBeCloseTo(100, 3);
  expect(s.orbitBlades).toEqual([]);
  expect(s.pools.find((pool) => pool.name === 'orbitBlades')).toEqual({
    name: 'orbitBlades',
    active: 0,
    total: 3,
  });
}

test('AC-6: restart after taking Orbit and Might gives the Bolt-only baseline', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await open(page);
  await takeUpgrade(page, 'sight');
  await step(page, 100);
  await takeUpgrade(page, 'might');
  await step(page, 100);
  const s = await loadoutState(page);
  expect(s.skills).toHaveLength(2);
  expect(s.passives!.might).toBe(1);

  await dieOnce(page);
  await page.keyboard.press('Enter');
  await step(page, 100);
  await expectBaseline(page);
  expect(errors).toEqual([]);

  // Skills were switched off globally for the death; the baseline must also survive further steps.
  await step(page, 500);
  expect((await loadoutState(page)).orbitBlades).toEqual([]);
});

test('AC-6: restart resets Swiftness, Magnet and Haste', async ({ page }) => {
  const errors = collectErrors(page);
  await open(page);
  await takeUpgrade(page, 'swiftness');
  await step(page, 100);
  await takeUpgrade(page, 'magnet');
  await step(page, 100);
  await takeUpgrade(page, 'haste');
  await step(page, 100);
  const before = await loadoutState(page);
  expect(before.player!.speed).toBeCloseTo(172.8, 2);
  expect(before.pickupRadius).toBeCloseTo(130, 2);
  expect(before.skills[0]!.cooldownMs).toBeCloseTo(736, 3);

  await dieOnce(page);
  await page.keyboard.press('Enter');
  await step(page, 100);
  await expectBaseline(page);
  expect((await loadoutState(page)).skills[0]!.cooldownMs).toBeCloseTo(800, 3);
  expect(errors).toEqual([]);
});

test('AC-6: Orbit can be taken again after a restart', async ({ page }) => {
  await open(page);
  await takeUpgrade(page, 'sight');
  await step(page, 100);
  await dieOnce(page);
  await page.keyboard.press('Enter');
  await step(page, 100);
  await setSkills(page, true);
  await setInvincible(page, true);
  await takeUpgrade(page, 'sight');
  await step(page, 100);
  const s = await loadoutState(page);
  expect(s.skills.find((w) => w.id === 'sight')).toMatchObject({ level: 1, count: 1 });
  expect(s.orbitBlades).toHaveLength(1);
});
