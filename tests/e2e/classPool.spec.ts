import { expect, test, type Page } from '@playwright/test';
import { setUpgradePool } from './helpers/runHooks';
import { levelUpOnce, openClass } from './helpers/bash';
import { loadoutState } from './helpers/loadout';

// Slice 16 AC-6: per-class level-up pools. Seed 1, quiet run (spawning off, invincible), level-ups
// through grantXp and pickUpgrade(0). Slice 17 AC-6: the pools gain Provoke, Endure and the class
// passives (Swordman only); Magnum Break leaves the Wizard.

const PASSIVES = ['swiftness', 'might', 'haste', 'magnet'];
const SWORDMAN_POOL = [
  'bash',
  'magnumBreak',
  'provoke',
  'endure',
  ...PASSIVES,
  'swordMastery',
  'hpRecovery',
];
const WIZARD_POOL = ['fireBolt', 'sight', ...PASSIVES];
const SWORDMAN_ONLY = ['bash', 'magnumBreak', 'provoke', 'endure', 'swordMastery', 'hpRecovery'];
const HEAL = 'heal';
const LEVEL_UPS = 40;

/** Every card id offered over `count` level-ups, always picking card 0. */
async function collectOffered(page: Page, count: number): Promise<string[]> {
  const offered: string[] = [];
  for (let i = 0; i < count; i++) offered.push(...(await levelUpOnce(page, 0)));
  return offered;
}

/** Opens `?test=1&seed=<seed>&class=<character>` quietly (spawning off, pickup off, invincible). */
async function openSeeded(page: Page, character: 'swordman' | 'wizard', seed: number) {
  await page.goto(`/?test=1&seed=${seed}&class=${character}`);
  await page.waitForFunction(() => window.__test?.ready === true);
  await page.evaluate(() => {
    const api = window.__test as unknown as {
      setSpawning(on: boolean): void;
      setPickup(on: boolean): void;
      setInvincible(on: boolean): void;
    };
    api.setSpawning(false);
    api.setPickup(false);
    api.setInvincible(true);
  });
}

test('AC-6: a Swordman is only ever offered its pool (Bash, Magnum Break, Provoke, Endure, 4 shared passives, Sword Mastery, Increase HP Recovery) or Heal (40 level-ups)', async ({
  page,
}) => {
  await openClass(page, 'swordman');
  const offered = await collectOffered(page, LEVEL_UPS);
  expect(offered.length).toBe(LEVEL_UPS * 3);
  const allowed = new Set([...SWORDMAN_POOL, HEAL]);
  for (const id of offered) expect(allowed.has(id), `unexpected card ${id}`).toBe(true);
  expect(offered).not.toContain('fireBolt');
  expect(offered).not.toContain('sight');
});

test('AC-6: every entry of the Swordman pool shows up at least once over seeds 1 to 3 (40 level-ups each)', async ({
  page,
}) => {
  const seen = new Set<string>();
  for (const seed of [1, 2, 3]) {
    await openSeeded(page, 'swordman', seed);
    for (const id of await collectOffered(page, LEVEL_UPS)) seen.add(id);
  }
  for (const id of SWORDMAN_POOL) expect(seen.has(id), `never offered: ${id}`).toBe(true);
});

test('AC-6: a Wizard is only ever offered Fire Bolt, Sight, the 4 shared passives or Heal, never a Swordman card (40 level-ups)', async ({
  page,
}) => {
  await openClass(page, 'wizard');
  const offered = await collectOffered(page, LEVEL_UPS);
  const allowed = new Set([...WIZARD_POOL, HEAL]);
  for (const id of offered) expect(allowed.has(id), `unexpected card ${id}`).toBe(true);
  for (const id of SWORDMAN_ONLY) expect(offered).not.toContain(id);
  const seen = new Set(offered);
  for (const id of WIZARD_POOL) expect(seen.has(id), `never offered: ${id}`).toBe(true);
});

test('AC-6: a Wizard with the test pool ["magnumBreak"] sees only Heal (Magnum Break is Swordman only)', async ({
  page,
}) => {
  await openClass(page, 'wizard');
  await setUpgradePool(page, ['magnumBreak']);
  const offered = await collectOffered(page, 3);
  for (const id of offered) expect(id).toBe(HEAL);
});

test('AC-6: the same seed gives the same Wizard cards on two page loads', async ({
  page,
  context,
}) => {
  await openClass(page, 'wizard');
  const first = await collectOffered(page, 10);
  const secondPage = await context.newPage();
  await openClass(secondPage, 'wizard');
  const second = await collectOffered(secondPage, 10);
  expect(second).toEqual(first);
});

test('AC-6: state().passives lists 4 keys for a Wizard and 6 for a Swordman', async ({ page }) => {
  await openClass(page, 'wizard');
  expect(Object.keys((await loadoutState(page)).passives!).sort()).toEqual([...PASSIVES].sort());
  await openClass(page, 'swordman');
  expect(Object.keys((await loadoutState(page)).passives!).sort()).toEqual(
    [...PASSIVES, 'swordMastery', 'hpRecovery'].sort(),
  );
});

test('AC-6: setUpgradePool still narrows the class pool (Swordman with ["bash"] sees only Bash and Heal)', async ({
  page,
}) => {
  await openClass(page, 'swordman');
  await setUpgradePool(page, ['bash']);
  const offered = await collectOffered(page, 6);
  expect(offered).toContain('bash');
  for (const id of offered) expect(['bash', HEAL]).toContain(id);
});

test('AC-6: a test pool entry the class does not own is not offered (Swordman with ["fireBolt"] sees only Heal)', async ({
  page,
}) => {
  await openClass(page, 'swordman');
  await setUpgradePool(page, ['fireBolt']);
  const offered = await collectOffered(page, 3);
  for (const id of offered) expect(id).toBe(HEAL);
});

test('AC-6: the same seed gives the same Swordman cards on two page loads', async ({
  page,
  context,
}) => {
  await openClass(page, 'swordman');
  const first = await collectOffered(page, 10);
  const secondPage = await context.newPage();
  await openClass(secondPage, 'swordman');
  const second = await collectOffered(secondPage, 10);
  expect(second).toEqual(first);
});
