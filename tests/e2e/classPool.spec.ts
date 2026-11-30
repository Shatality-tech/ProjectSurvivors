import { expect, test, type Page } from '@playwright/test';
import { setUpgradePool } from './helpers/runHooks';
import { levelUpOnce, openClass } from './helpers/bash';

// Slice 16 AC-6: per-class level-up pools. Seed 1, quiet run (spawning off, invincible), level-ups
// through grantXp and pickUpgrade(0).

const PASSIVES = ['swiftness', 'might', 'haste', 'magnet'];
const HEAL = 'heal';
const LEVEL_UPS = 40;

/** Every card id offered over `count` level-ups, always picking card 0. */
async function collectOffered(page: Page, count: number): Promise<string[]> {
  const offered: string[] = [];
  for (let i = 0; i < count; i++) offered.push(...(await levelUpOnce(page, 0)));
  return offered;
}

test('AC-6: a Swordman is only ever offered Bash, Magnum Break, the 4 passives or Heal (40 level-ups)', async ({
  page,
}) => {
  await openClass(page, 'swordman');
  const offered = await collectOffered(page, LEVEL_UPS);
  expect(offered.length).toBe(LEVEL_UPS * 3);
  const allowed = new Set(['bash', 'magnumBreak', ...PASSIVES, HEAL]);
  for (const id of offered) expect(allowed.has(id), `unexpected card ${id}`).toBe(true);
  expect(offered).not.toContain('fireBolt');
  expect(offered).not.toContain('sight');
});

test('AC-6: the Swordman is offered Bash and Magnum Break at least once over 40 level-ups', async ({
  page,
}) => {
  await openClass(page, 'swordman');
  const offered = new Set(await collectOffered(page, LEVEL_UPS));
  expect(offered.has('bash')).toBe(true);
  expect(offered.has('magnumBreak')).toBe(true);
});

test('AC-6: a Wizard is never offered Bash and keeps its catalog (Fire Bolt, Sight, Magnum Break, passives)', async ({
  page,
}) => {
  await openClass(page, 'wizard');
  const offered = await collectOffered(page, LEVEL_UPS);
  const allowed = new Set(['fireBolt', 'sight', 'magnumBreak', ...PASSIVES, HEAL]);
  for (const id of offered) expect(allowed.has(id), `unexpected card ${id}`).toBe(true);
  expect(offered).not.toContain('bash');
  const seen = new Set(offered);
  for (const id of ['fireBolt', 'sight', 'magnumBreak']) expect(seen.has(id)).toBe(true);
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
