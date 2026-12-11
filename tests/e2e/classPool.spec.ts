import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { setNeutralStats, setUpgradePool } from './helpers/runHooks';
import { levelUpOnce, openClass } from './helpers/bash';
import { loadoutState } from './helpers/loadout';

// Slice 16 AC-6: per-class level-up pools. Seed 1, quiet run (spawning off, invincible), level-ups
// through grantXp and pickUpgrade(0). Slice 17 AC-6: the pools gain Provoke, Endure and the class
// passives (Knight only); Magnum Break leaves the Wizard.

const PASSIVES = ['swiftness', 'might', 'haste', 'magnet'];
// Owner 2026-12-01: the Knight has only its Ragnarok entries, no shared passives.
const KNIGHT_POOL = [
  'bash',
  'magnumBreak',
  'provoke',
  'endure',
  'pierce',
  'bowlingBash',
  'brandishSpear',
  'spearBoomerang',
  'counterAttack',
  'swordMastery',
  'hpRecovery',
  'spearMastery',
  'pecoPecoRide',
  'twoHandQuicken',
];
const WIZARD_POOL = ['fireBolt', 'sight', ...PASSIVES];
const KNIGHT_ONLY = KNIGHT_POOL;
const HEAL = 'heal';
const LEVEL_UPS = 40;

/** Every card id offered over `count` level-ups, always picking card 0. */
async function collectOffered(page: Page, count: number): Promise<string[]> {
  const offered: string[] = [];
  for (let i = 0; i < count; i++) offered.push(...(await levelUpOnce(page, 0)));
  return offered;
}

/** Opens `?test=1&seed=<seed>&class=<character>` quietly (spawning off, pickup off, invincible). */
async function openSeeded(page: Page, character: 'knight' | 'wizard', seed: number) {
  await page.goto(`/?test=1&seed=${seed}&class=${character}`);
  await page.waitForFunction(() => window.__test?.ready === true);
  if (character === 'knight') await setNeutralStats(page); // slice 43: pre-slice Knight numbers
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

test('AC-6: a Knight is only ever offered its pool (Bash, Magnum Break, Provoke, Endure, Sword Mastery, Increase HP Recovery) or Heal, never a shared passive (40 level-ups)', async ({
  page,
}) => {
  await openClass(page, 'knight');
  const offered = await collectOffered(page, LEVEL_UPS);
  expect(offered.length).toBe(LEVEL_UPS * 3);
  const allowed = new Set([...KNIGHT_POOL, HEAL]);
  for (const id of offered) expect(allowed.has(id), `unexpected card ${id}`).toBe(true);
  expect(offered).not.toContain('fireBolt');
  expect(offered).not.toContain('sight');
  for (const id of PASSIVES) expect(offered, `shared passive offered: ${id}`).not.toContain(id);
});

test('AC-6: every entry of the Knight pool shows up at least once over seeds 1 to 3 (40 level-ups each)', async ({
  page,
}) => {
  // 120 level-ups, each several page round trips; slower under 4 workers than the 30 s default allows.
  test.setTimeout(90_000);
  const seen = new Set<string>();
  for (const seed of [1, 2, 3]) {
    await openSeeded(page, 'knight', seed);
    for (const id of await collectOffered(page, LEVEL_UPS)) seen.add(id);
  }
  for (const id of KNIGHT_POOL) expect(seen.has(id), `never offered: ${id}`).toBe(true);
});

test('AC-6: a Wizard is only ever offered Fire Bolt, Sight, the 4 shared passives or Heal, never a Knight card (40 level-ups)', async ({
  page,
}) => {
  await openClass(page, 'wizard');
  const offered = await collectOffered(page, LEVEL_UPS);
  const allowed = new Set([...WIZARD_POOL, HEAL]);
  for (const id of offered) expect(allowed.has(id), `unexpected card ${id}`).toBe(true);
  for (const id of KNIGHT_ONLY) expect(offered).not.toContain(id);
  const seen = new Set(offered);
  for (const id of WIZARD_POOL) expect(seen.has(id), `never offered: ${id}`).toBe(true);
});

test('AC-6: a Wizard with the test pool ["magnumBreak"] sees only Heal (Magnum Break is Knight only)', async ({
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

test('AC-6: state().passives lists 4 keys for a Wizard and 9 for a Knight', async ({ page }) => {
  await openClass(page, 'wizard');
  expect(Object.keys((await loadoutState(page)).passives!).sort()).toEqual([...PASSIVES].sort());
  await openClass(page, 'knight');
  expect(Object.keys((await loadoutState(page)).passives!).sort()).toEqual(
    [
      ...PASSIVES,
      'swordMastery',
      'hpRecovery',
      'spearMastery',
      'pecoPecoRide',
      'twoHandQuicken',
    ].sort(),
  );
});

test('AC-6: setUpgradePool still narrows the class pool (Knight with ["bash"] sees only Bash and Heal)', async ({
  page,
}) => {
  await openClass(page, 'knight');
  await setUpgradePool(page, ['bash']);
  const offered = await collectOffered(page, 6);
  expect(offered).toContain('bash');
  for (const id of offered) expect(['bash', HEAL]).toContain(id);
});

test('AC-6: a test pool entry the class does not own is not offered (Knight with ["fireBolt"] sees only Heal)', async ({
  page,
}) => {
  await openClass(page, 'knight');
  await setUpgradePool(page, ['fireBolt']);
  const offered = await collectOffered(page, 3);
  for (const id of offered) expect(id).toBe(HEAL);
});

test('AC-6: the same seed gives the same Knight cards on two page loads', async ({
  page,
  context,
}) => {
  await openClass(page, 'knight');
  const first = await collectOffered(page, 10);
  const secondPage = await context.newPage();
  await openClass(secondPage, 'knight');
  const second = await collectOffered(secondPage, 10);
  expect(second).toEqual(first);
});
