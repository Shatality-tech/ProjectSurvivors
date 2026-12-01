import { expect, test } from '@playwright/test';
import { grantXp, open, pickUpgrade, setUpgradePool, step } from './helpers/runHooks';
import { errorNameOf, loadoutState } from './helpers/loadout';

// Slice 07 AC-2: taking a new skill on level-up.

const HEAL = { id: 'heal', level: 0 };

test('AC-2: Orbit pool offers { sight, 1 } plus 2 Heals; picking adds Orbit L1 and resumes', async ({
  page,
}) => {
  await open(page);
  await setUpgradePool(page, ['sight']);
  await grantXp(page, 5);
  await step(page, 100);
  let s = await loadoutState(page);
  expect(s.overlay).toBe('levelUp');
  const choices = s.levelUp!.choices;
  expect(choices).toHaveLength(3);
  expect(choices.filter((c) => c.id === 'sight')).toEqual([{ id: 'sight', level: 1 }]);
  expect(choices.filter((c) => c.id === 'heal')).toEqual([HEAL, HEAL]);

  await pickUpgrade(
    page,
    choices.findIndex((c) => c.id === 'sight'),
  );
  s = await loadoutState(page);
  expect(s.skills).toHaveLength(2);
  expect(s.skills[0]).toMatchObject({ id: 'fireBolt', level: 1 });
  expect(s.skills[1]).toMatchObject({ id: 'sight', level: 1, damage: 8, count: 1, range: 70 });

  const before = s.elapsedMs;
  await step(page, 100);
  s = await loadoutState(page);
  expect(s.paused).toBe(false);
  expect(s.elapsedMs).toBeGreaterThan(before);
});

test('AC-2: the next level-up offers { sight, 2 }; picking it gives 2 blades', async ({ page }) => {
  await open(page);
  await setUpgradePool(page, ['sight']);
  await grantXp(page, 5);
  await step(page, 100);
  let s = await loadoutState(page);
  await pickUpgrade(
    page,
    s.levelUp!.choices.findIndex((c) => c.id === 'sight'),
  );
  await step(page, 100);

  await grantXp(page, 10);
  await step(page, 100);
  s = await loadoutState(page);
  expect(s.levelUp!.choices.filter((c) => c.id === 'sight')).toEqual([{ id: 'sight', level: 2 }]);
  await pickUpgrade(
    page,
    s.levelUp!.choices.findIndex((c) => c.id === 'sight'),
  );
  s = await loadoutState(page);
  const orbit = s.skills.find((w) => w.id === 'sight')!;
  expect(orbit).toMatchObject({ level: 2, count: 2 });
});

test('AC-2: Pulse pool offers { magnumBreak, 1 }; picking adds Pulse L1 with its stats', async ({
  page,
}) => {
  await open(page, '?test=1&seed=1&class=swordman');
  await setUpgradePool(page, ['magnumBreak']);
  await grantXp(page, 5);
  await step(page, 100);
  let s = await loadoutState(page);
  const choices = s.levelUp!.choices;
  expect(choices.filter((c) => c.id === 'magnumBreak')).toEqual([{ id: 'magnumBreak', level: 1 }]);
  expect(choices.filter((c) => c.id === 'heal')).toEqual([HEAL, HEAL]);
  await pickUpgrade(
    page,
    choices.findIndex((c) => c.id === 'magnumBreak'),
  );
  s = await loadoutState(page);
  expect(s.skills[0]).toMatchObject({ id: 'bash', level: 1 });
  expect(s.skills[1]).toMatchObject({
    id: 'magnumBreak',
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
    expect(choice.level).toBe(choice.id === 'fireBolt' ? 2 : 1);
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
  expect(await errorNameOf(page, 'setUpgradePool', [['fireBolt', 'toString']])).toBe('TypeError');
  expect(await errorNameOf(page, 'setUpgradePool', ['fireBolt'])).toBe('TypeError');
  expect(await errorNameOf(page, 'setUpgradePool', [['fireBolt']])).toBe('none');
});

test('AC-2: setUpgradePool(null) restores the full catalog', async ({ page }) => {
  await open(page);
  await setUpgradePool(page, ['sight']);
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

test('AC-2: setSkills with an unknown skill id throws TypeError', async ({ page }) => {
  await open(page);
  expect(await errorNameOf(page, 'setSkills', [false, 'nope'])).toBe('TypeError');
  expect(await errorNameOf(page, 'setSkills', [false, 'toString'])).toBe('TypeError');
  expect(await errorNameOf(page, 'setSkills', [true, 'sight'])).toBe('none');
});

test('AC-2: a skill at max level is not offered again (Orbit L5 leaves only Heals in an Orbit-only pool)', async ({
  page,
}) => {
  await open(page);
  await setUpgradePool(page, ['sight']);
  for (let level = 1; level <= 5; level++) {
    const s = await loadoutState(page);
    await grantXp(page, s.xpToNext - s.xp);
    await step(page, 100);
    const choices = (await loadoutState(page)).levelUp!.choices;
    await pickUpgrade(
      page,
      choices.findIndex((c) => c.id === 'sight'),
    );
  }
  expect((await loadoutState(page)).skills.find((w) => w.id === 'sight')!.level).toBe(5);
  await step(page, 100);
  const s = await loadoutState(page);
  await grantXp(page, s.xpToNext - s.xp);
  await step(page, 100);
  expect((await loadoutState(page)).levelUp!.choices).toEqual([HEAL, HEAL, HEAL]);
});
