import { expect, test } from '@playwright/test';
import { grantXp, open, pickUpgrade, setUpgradePool, step } from './helpers/runHooks';
import { errorNameOf, loadoutState } from './helpers/loadout';

// Slice 07 AC-2: taking a new weapon on level-up.

const HEAL = { id: 'heal', level: 0 };

test('AC-2: Orbit pool offers { orbit, 1 } plus 2 Heals; picking adds Orbit L1 and resumes', async ({
  page,
}) => {
  await open(page);
  await setUpgradePool(page, ['orbit']);
  await grantXp(page, 5);
  await step(page, 100);
  let s = await loadoutState(page);
  expect(s.overlay).toBe('levelUp');
  const choices = s.levelUp!.choices;
  expect(choices).toHaveLength(3);
  expect(choices.filter((c) => c.id === 'orbit')).toEqual([{ id: 'orbit', level: 1 }]);
  expect(choices.filter((c) => c.id === 'heal')).toEqual([HEAL, HEAL]);

  await pickUpgrade(
    page,
    choices.findIndex((c) => c.id === 'orbit'),
  );
  s = await loadoutState(page);
  expect(s.weapons).toHaveLength(2);
  expect(s.weapons[0]).toMatchObject({ id: 'bolt', level: 1 });
  expect(s.weapons[1]).toMatchObject({ id: 'orbit', level: 1, damage: 8, count: 1, range: 70 });

  const before = s.elapsedMs;
  await step(page, 100);
  s = await loadoutState(page);
  expect(s.paused).toBe(false);
  expect(s.elapsedMs).toBeGreaterThan(before);
});

test('AC-2: the next level-up offers { orbit, 2 }; picking it gives 2 blades', async ({ page }) => {
  await open(page);
  await setUpgradePool(page, ['orbit']);
  await grantXp(page, 5);
  await step(page, 100);
  let s = await loadoutState(page);
  await pickUpgrade(
    page,
    s.levelUp!.choices.findIndex((c) => c.id === 'orbit'),
  );
  await step(page, 100);

  await grantXp(page, 10);
  await step(page, 100);
  s = await loadoutState(page);
  expect(s.levelUp!.choices.filter((c) => c.id === 'orbit')).toEqual([{ id: 'orbit', level: 2 }]);
  await pickUpgrade(
    page,
    s.levelUp!.choices.findIndex((c) => c.id === 'orbit'),
  );
  s = await loadoutState(page);
  const orbit = s.weapons.find((w) => w.id === 'orbit')!;
  expect(orbit).toMatchObject({ level: 2, count: 2 });
});

test('AC-2: Pulse pool offers { pulse, 1 }; picking adds Pulse L1 with its stats', async ({
  page,
}) => {
  await open(page);
  await setUpgradePool(page, ['pulse']);
  await grantXp(page, 5);
  await step(page, 100);
  let s = await loadoutState(page);
  const choices = s.levelUp!.choices;
  expect(choices.filter((c) => c.id === 'pulse')).toEqual([{ id: 'pulse', level: 1 }]);
  expect(choices.filter((c) => c.id === 'heal')).toEqual([HEAL, HEAL]);
  await pickUpgrade(
    page,
    choices.findIndex((c) => c.id === 'pulse'),
  );
  s = await loadoutState(page);
  expect(s.weapons[0]).toMatchObject({ id: 'bolt', level: 1 });
  expect(s.weapons[1]).toMatchObject({
    id: 'pulse',
    level: 1,
    damage: 12,
    cooldownMs: 2000,
    range: 90,
  });
});

test('AC-2: full catalog offers 3 distinct non-Heal choices, each at current + 1', async ({
  page,
}) => {
  await open(page);
  await grantXp(page, 5);
  await step(page, 100);
  const s = await loadoutState(page);
  const choices = s.levelUp!.choices;
  expect(choices).toHaveLength(3);
  expect(new Set(choices.map((c) => c.id)).size).toBe(3);
  for (const choice of choices) {
    expect(choice.id).not.toBe('heal');
    // Bolt is owned at L1, everything else is unowned.
    expect(choice.level).toBe(choice.id === 'bolt' ? 2 : 1);
  }
});

test('AC-2: two fresh pages with seed 1 show identical full-catalog choices', async ({
  page,
  context,
}) => {
  await open(page, '?test=1&seed=1');
  await grantXp(page, 5);
  await step(page, 100);
  const first = (await loadoutState(page)).levelUp!.choices;

  const second = await context.newPage();
  await open(second, '?test=1&seed=1');
  await grantXp(second, 5);
  await step(second, 100);
  const again = (await loadoutState(second)).levelUp!.choices;
  expect(again).toEqual(first);
});

test('AC-2: setUpgradePool with an unknown id throws TypeError, with a non-array too', async ({
  page,
}) => {
  await open(page);
  expect(await errorNameOf(page, 'setUpgradePool', [['nope']])).toBe('TypeError');
  expect(await errorNameOf(page, 'setUpgradePool', [['bolt', 'toString']])).toBe('TypeError');
  expect(await errorNameOf(page, 'setUpgradePool', ['bolt'])).toBe('TypeError');
  expect(await errorNameOf(page, 'setUpgradePool', [['bolt']])).toBe('none');
});

test('AC-2: setUpgradePool(null) restores the full catalog', async ({ page }) => {
  await open(page);
  await setUpgradePool(page, ['orbit']);
  await setUpgradePool(page, null);
  await grantXp(page, 5);
  await step(page, 100);
  const choices = (await loadoutState(page)).levelUp!.choices;
  expect(choices.every((c) => c.id !== 'heal')).toBe(true);
});

test('AC-2: an empty pool offers 3 Heals', async ({ page }) => {
  await open(page);
  await setUpgradePool(page, []);
  await grantXp(page, 5);
  await step(page, 100);
  expect((await loadoutState(page)).levelUp!.choices).toEqual([HEAL, HEAL, HEAL]);
});

test('AC-2: setWeapons with an unknown weapon id throws TypeError', async ({ page }) => {
  await open(page);
  expect(await errorNameOf(page, 'setWeapons', [false, 'nope'])).toBe('TypeError');
  expect(await errorNameOf(page, 'setWeapons', [false, 'toString'])).toBe('TypeError');
  expect(await errorNameOf(page, 'setWeapons', [true, 'orbit'])).toBe('none');
});

test('AC-2: a weapon at max level is not offered again (Orbit L5 leaves only Heals in an Orbit-only pool)', async ({
  page,
}) => {
  await open(page);
  await setUpgradePool(page, ['orbit']);
  for (let level = 1; level <= 5; level++) {
    const s = await loadoutState(page);
    await grantXp(page, s.xpToNext - s.xp);
    await step(page, 100);
    const choices = (await loadoutState(page)).levelUp!.choices;
    await pickUpgrade(
      page,
      choices.findIndex((c) => c.id === 'orbit'),
    );
  }
  expect((await loadoutState(page)).weapons.find((w) => w.id === 'orbit')!.level).toBe(5);
  await step(page, 100);
  const s = await loadoutState(page);
  await grantXp(page, s.xpToNext - s.xp);
  await step(page, 100);
  expect((await loadoutState(page)).levelUp!.choices).toEqual([HEAL, HEAL, HEAL]);
});
