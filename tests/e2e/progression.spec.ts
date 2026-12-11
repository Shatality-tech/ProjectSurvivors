import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { totalXpToReach, xpToNext } from '../../src/progression/rules/xpCurve';
import {
  bringFireBoltToLevel5,
  choiceIndex,
  collectErrors,
  dropGem,
  grantXp,
  open as openQuiet,
  pickFireBolt,
  pickUpgrade,
  setInvincible,
  setUpgradePool,
  setPickup,
  setSkills,
  setMove,
  spawn,
  state,
  step,
} from './helpers/runHooks';

/** Slice 07 decision 1: Bolt-only level-up pool, so these Bolt/Heal tests keep their meaning. */
async function open(page: Page, query?: string, quiet?: boolean): Promise<void> {
  await openQuiet(page, query, quiet);
  await setUpgradePool(page, ['fireBolt']);
}

/**
 * Name of the error thrown by `window.__test[hook](...args)`, or 'none'. Numbers that do not survive
 * Playwright serialization are passed as the strings 'NaN' / 'Infinity' and mapped back in the page.
 */
async function errorNameOf(page: Page, hook: string, args: (number | string)[]): Promise<string> {
  return page.evaluate(
    ({ name, rawArgs }) => {
      const api = window.__test as unknown as Record<string, (...a: unknown[]) => unknown>;
      const parsed = rawArgs.map((arg) => {
        if (arg === 'NaN') return NaN;
        if (arg === 'Infinity') return Infinity;
        return arg;
      });
      try {
        api[name]!(...parsed);
        return 'none';
      } catch (e) {
        if (e instanceof RangeError) return 'RangeError';
        if (e instanceof TypeError) return 'TypeError';
        if (e instanceof Error) return 'Error';
        return String(e);
      }
    },
    { name: hook, rawArgs: args },
  );
}

// ---------------------------------------------------------------- AC-3: gems and magnet

test('AC-3: a gem outside the pickup radius stays put; one inside is attracted and collected', async ({
  page,
}) => {
  await open(page);
  await setSkills(page, false);
  await dropGem(page, 150, 0, 1);
  expect((await state(page)).gems!.active).toBe(1);
  await step(page, 1000);
  let s = await state(page);
  expect(s.gems!.active).toBe(1);
  expect(s.xp).toBe(0);

  await dropGem(page, 40, 0, 1);
  await step(page, 500);
  s = await state(page);
  expect(s.gems!.active).toBe(1);
  expect(s.xp).toBe(1);
});

test('AC-3: a gem beyond the recycle radius is kept', async ({ page }) => {
  await open(page);
  await setSkills(page, false);
  await dropGem(page, 2000, 0, 1);
  await step(page, 2000);
  const s = await state(page);
  expect(s.gems!.active).toBe(1);
  expect(s.xp).toBe(0);
});

test('AC-3: with pickup off a gem inside the radius stays and gives no XP', async ({ page }) => {
  await open(page);
  await setSkills(page, false);
  await setPickup(page, false);
  await dropGem(page, 40, 0, 1);
  await step(page, 1000);
  const s = await state(page);
  expect(s.gems!.active).toBe(1);
  expect(s.xp).toBe(0);
});

test('AC-3: a kill drops a gem worth the enemy XP; walking over it collects it', async ({
  page,
}) => {
  await open(page);
  await spawn(page, 'walker', 1, { x: 200, y: 0 });
  await step(page, 1000);
  let s = await state(page);
  expect(s.kills).toBe(1);
  expect(s.gems!.active).toBe(1);
  expect(s.gems!.xpTotal).toBe(1);
  expect(s.xp).toBe(0);

  await setMove(page, 1, 0);
  await step(page, 1500);
  s = await state(page);
  expect(s.gems!.active).toBe(0);
  expect(s.xp).toBe(1);
});

test('AC-3: a brute kill drops a gem worth 4 XP', async ({ page }) => {
  await open(page);
  await setPickup(page, false);
  await spawn(page, 'brute', 1, { x: 300, y: 0 });
  await step(page, 4500);
  const s = await state(page);
  expect(s.kills).toBe(1);
  expect(s.gems!.active).toBe(1);
  expect(s.gems!.xpTotal).toBe(4);
});

test('AC-3: 201 gems fill the pool of 200 and the 201st XP goes to the oldest gem', async ({
  page,
}) => {
  await open(page);
  await setSkills(page, false);
  await page.evaluate(() => {
    const api = window.__test as unknown as { dropGem(x: number, y: number, xp: number): void };
    for (let i = 0; i < 201; i++) api.dropGem(300, 0, 1);
  });
  let s = await state(page);
  expect(s.gems!.active).toBe(200);
  expect(s.gems!.total).toBe(200);
  expect(s.gems!.xpTotal).toBe(201);
  await step(page, 1000);
  s = await state(page);
  expect(s.gems).toEqual({ active: 200, total: 200, xpTotal: 201 });
});

test('AC-3: dropGem validates its arguments', async ({ page }) => {
  await open(page);
  expect(await errorNameOf(page, 'dropGem', ['NaN', 0, 1])).toBe('TypeError');
  expect(await errorNameOf(page, 'dropGem', [0, 'Infinity', 1])).toBe('TypeError');
  expect(await errorNameOf(page, 'dropGem', [0, 0, 0])).toBe('RangeError');
  expect(await errorNameOf(page, 'dropGem', [0, 0, -1])).toBe('RangeError');
  expect(await errorNameOf(page, 'dropGem', [0, 0, 1.5])).toBe('RangeError');
  expect((await state(page)).gems!.active).toBe(0);
});

// ---------------------------------------------------------------- AC-4: level-up overlay

test('AC-4: 4 XP does not level up; the 5th XP opens the overlay and pauses the run exactly', async ({
  page,
}) => {
  await open(page);
  await grantXp(page, 4);
  await step(page, 100);
  let s = await state(page);
  expect(s.level).toBe(1);
  expect(s.xp).toBe(4);
  expect(s.xpToNext).toBe(5);
  expect(s.overlay).toBeNull();
  expect(s.elapsedMs).toBe(100);

  await grantXp(page, 1);
  await step(page, 1000);
  s = await state(page);
  expect(s.level).toBe(2);
  expect(s.xp).toBe(0);
  expect(s.xpToNext).toBe(10);
  expect(s.overlay).toBe('levelUp');
  expect(s.paused).toBe(true);
  expect(s.elapsedMs).toBe(100);
  expect(s.levelUp!.choices).toHaveLength(3);
  expect(s.levelUp!.choices.filter((c) => c.id === 'fireBolt')).toEqual([
    { id: 'fireBolt', level: 2 },
  ]);
  expect(s.levelUp!.choices.filter((c) => c.id === 'heal')).toEqual([
    { id: 'heal', level: 0 },
    { id: 'heal', level: 0 },
  ]);
});

test('AC-4: picking Bolt applies L2 (count 2) and the next step resumes the run', async ({
  page,
}) => {
  await open(page);
  await grantXp(page, 4);
  await step(page, 100);
  await grantXp(page, 1);
  await step(page, 1000);
  await pickUpgrade(page, await choiceIndex(page, 'fireBolt'));
  expect((await state(page)).skills[0]).toMatchObject({ id: 'fireBolt', level: 2, count: 2 });
  await step(page, 1000);
  const s = await state(page);
  expect(s.overlay).toBeNull();
  expect(s.paused).toBe(false);
  expect(s.levelUp).toBeNull();
  expect(s.elapsedMs).toBe(1100);
});

test('AC-4: grantXp(15) queues two level-ups; the overlay stays until both are answered', async ({
  page,
}) => {
  await open(page);
  await grantXp(page, 15);
  expect((await state(page)).level).toBe(3);
  await step(page, 100);
  let s = await state(page);
  expect(s.overlay).toBe('levelUp');
  expect(s.elapsedMs).toBe(0);

  await pickFireBolt(page);
  s = await state(page);
  expect(s.overlay).toBe('levelUp');
  expect(s.levelUp!.choices.filter((c) => c.id === 'fireBolt')).toEqual([
    { id: 'fireBolt', level: 3 },
  ]);

  await pickFireBolt(page);
  await step(page, 100);
  s = await state(page);
  expect(s.overlay).toBeNull();
  expect(s.skills[0]).toMatchObject({ id: 'fireBolt', level: 3, damage: 15 });
});

test('AC-4: picking a Heal card heals 30 HP', async ({ page }) => {
  await open(page);
  await setSkills(page, false);
  await setInvincible(page, false);
  await spawn(page, 'walker', 1, { x: 0, y: 0 });
  await step(page, 1700);
  expect((await state(page)).player!.hp).toBe(68);
  await grantXp(page, 5);
  await step(page, 100);
  await pickUpgrade(page, await choiceIndex(page, 'heal'));
  expect((await state(page)).player!.hp).toBe(98);
});

test('AC-4: Heal is capped at max HP', async ({ page }) => {
  await open(page);
  await setSkills(page, false);
  await setInvincible(page, false);
  await spawn(page, 'walker', 1, { x: 0, y: 0 });
  await step(page, 100);
  expect((await state(page)).player!.hp).toBe(92);
  await grantXp(page, 5);
  await step(page, 100);
  await pickUpgrade(page, await choiceIndex(page, 'heal'));
  expect((await state(page)).player!.hp).toBe(100);
});

test('AC-4: picking a Heal card leaves the skill level unchanged and the run resumes', async ({
  page,
}) => {
  await open(page);
  await grantXp(page, 5);
  await step(page, 100);
  await pickUpgrade(page, await choiceIndex(page, 'heal'));
  await step(page, 100);
  const s = await state(page);
  expect(s.skills[0]).toMatchObject({ id: 'fireBolt', level: 1, count: 1 });
  expect(s.overlay).toBeNull();
  expect(s.paused).toBe(false);
});

test('AC-4: after Bolt L5 further level-ups offer only Heals', async ({ page }) => {
  await open(page);
  await bringFireBoltToLevel5(page);
  let s = await state(page);
  expect(s.skills[0]).toMatchObject({ id: 'fireBolt', level: 5, count: 3, pierce: 2 });
  expect(s.overlay).toBeNull();

  // Level 5 needs xpToNext(5) XP to reach 6.
  await grantXp(page, xpToNext(5));
  await step(page, 100);
  s = await state(page);
  expect(s.level).toBe(6);
  expect(s.overlay).toBe('levelUp');
  expect(s.levelUp!.choices).toEqual([
    { id: 'heal', level: 0 },
    { id: 'heal', level: 0 },
    { id: 'heal', level: 0 },
  ]);
});

test('AC-4: pickUpgrade without an open overlay throws Error', async ({ page }) => {
  await open(page);
  expect(await errorNameOf(page, 'pickUpgrade', [0])).toBe('Error');
});

test('AC-4: pickUpgrade with a bad index throws RangeError and keeps the overlay open', async ({
  page,
}) => {
  await open(page);
  await grantXp(page, 5);
  await step(page, 100);
  for (const bad of [3, -1, 1.5, 'NaN']) {
    expect(await errorNameOf(page, 'pickUpgrade', [bad])).toBe('RangeError');
  }
  const s = await state(page);
  expect(s.overlay).toBe('levelUp');
  expect(s.levelUp!.choices).toHaveLength(3);
  expect(s.level).toBe(2);
});

test('AC-4: grantXp rejects negative and non-integer amounts', async ({ page }) => {
  await open(page);
  expect(await errorNameOf(page, 'grantXp', [-1])).toBe('RangeError');
  expect(await errorNameOf(page, 'grantXp', [1.5])).toBe('RangeError');
  expect(await errorNameOf(page, 'grantXp', ['NaN'])).toBe('RangeError');
  const s = await state(page);
  expect(s.level).toBe(1);
  expect(s.xp).toBe(0);
});

test('AC-4: grantXp(0) changes nothing', async ({ page }) => {
  await open(page);
  await grantXp(page, 0);
  await step(page, 100);
  const s = await state(page);
  expect(s.level).toBe(1);
  expect(s.xp).toBe(0);
  expect(s.overlay).toBeNull();
});

test('AC-4: two pages with seed 1 offer identical choices after grantXp(totalXpToReach(5))', async ({
  page,
  context,
}) => {
  const setup = async (p: Page): Promise<void> => {
    await open(p);
    await grantXp(p, totalXpToReach(5));
    await step(p, 100);
  };
  await setup(page);
  const first = await state(page);
  const second = await context.newPage();
  await setup(second);
  const other = await state(second);
  expect(first.paused).toBe(true);
  expect(other.paused).toBe(true);
  expect(first.levelUp).not.toBeNull();
  expect(other.levelUp).toEqual(first.levelUp);
});

// ---------------------------------------------------------------- AC-6: Bolt upgrades in play

test('AC-6: Bolt L2 fires two bolts at distinct targets, both walkers die by 600 ms', async ({
  page,
}) => {
  await open(page);
  await grantXp(page, 5);
  await step(page, 100);
  await pickFireBolt(page);
  await step(page, 100);
  await spawn(page, 'walker', 1, { x: 200, y: 0 });
  await spawn(page, 'walker', 1, { x: -200, y: 0 });
  await step(page, 600);
  const s = await state(page);
  expect(s.kills).toBe(2);
  expect(s.enemies!.active).toBe(0);
});

test('AC-6: with one enemy in range both L2 bolts go at it', async ({ page }) => {
  await open(page);
  await grantXp(page, 5);
  await step(page, 100);
  await pickFireBolt(page);
  await step(page, 100);
  await spawn(page, 'walker', 1, { x: 200, y: 0 });
  await step(page, 17);
  expect((await state(page)).projectiles!.active).toBe(2);
});

test('AC-6: Bolt L5 pierce 2 hits each enemy once per bolt (first volley 45 damage, then dead)', async ({
  page,
}) => {
  await open(page);
  await bringFireBoltToLevel5(page);
  await spawn(page, 'brute', 1, { x: 300, y: 0 });
  await step(page, 1000);
  let s = await state(page);
  expect(s.kills).toBe(0);
  expect(s.enemies!.active).toBe(1);
  await step(page, 500);
  s = await state(page);
  expect(s.kills).toBe(1);
});

// ---------------------------------------------------------------- AC-7: restart, pools and bench

test('AC-7: the gem pool is 200 at ready and after steps; one gems pool entry', async ({
  page,
}) => {
  await open(page);
  let s = await state(page);
  expect(s.gems).toEqual({ active: 0, total: 200, xpTotal: 0 });
  expect(s.pools.filter((pool) => pool.name === 'gems')).toEqual([
    { name: 'gems', active: 0, total: 200 },
  ]);
  await step(page, 3000);
  s = await state(page);
  expect(s.gems!.total).toBe(200);
  expect(s.pools.filter((pool) => pool.name === 'gems')).toHaveLength(1);
  expect(s.pools.find((pool) => pool.name === 'gems')!.total).toBe(200);
});

test('AC-7: restart after death resets level, XP, skill, gems and the pause state', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await open(page);
  await grantXp(page, 5);
  await step(page, 100);
  await pickFireBolt(page);
  await step(page, 100);
  expect((await state(page)).skills[0]!.level).toBe(2);

  await setSkills(page, false);
  await setInvincible(page, false);
  await spawn(page, 'brute', 1, { x: 0, y: 0 });
  await step(page, 4000);
  let s = await state(page);
  expect(s.scene).toBe('GameOver');
  expect(s.gameOver!.level).toBe(2);

  await page.keyboard.press('Enter');
  await step(page, 100);
  s = await state(page);
  expect(s.scene).toBe('Game');
  expect(s.level).toBe(1);
  expect(s.xp).toBe(0);
  expect(s.skills[0]!.level).toBe(1);
  expect(s.gems).toEqual({ active: 0, total: 200, xpTotal: 0 });
  expect(s.pools.filter((pool) => pool.name === 'gems')).toEqual([
    { name: 'gems', active: 0, total: 200 },
  ]);
  expect(s.overlay).toBeNull();
  expect(s.paused).toBe(false);

  // The restart frame itself advances the clock by about 83 ms, so measure from here.
  const baseline = s.elapsedMs;
  await grantXp(page, 4);
  await step(page, 100);
  s = await state(page);
  expect(s.elapsedMs).toBe(baseline + 100);
  expect(s.level).toBe(1);

  await grantXp(page, 1);
  await step(page, 1000);
  s = await state(page);
  expect(s.level).toBe(2);
  expect(s.overlay).toBe('levelUp');
  expect(s.elapsedMs).toBe(baseline + 100);
  expect(errors).toEqual([]);
});

test('AC-7: restart clears gems that were still on the field', async ({ page }) => {
  await open(page);
  await setSkills(page, false);
  await dropGem(page, 300, 0, 1);
  await dropGem(page, 300, 10, 1);
  expect((await state(page)).gems!.active).toBe(2);
  await setInvincible(page, false);
  await spawn(page, 'brute', 1, { x: 0, y: 0 });
  await step(page, 4000);
  expect((await state(page)).scene).toBe('GameOver');
  await page.keyboard.press('Enter');
  await step(page, 100);
  const s = await state(page);
  expect(s.gems).toEqual({ active: 0, total: 200, xpTotal: 0 });
});

// ---------------------------------------------------------------- Slice 15b AC-3: new curve, same flow

test('AC-3: at level 4 with 25 XP into the level the XP bar fraction is 50 %', async ({ page }) => {
  await open(page);
  await grantXp(page, totalXpToReach(4) + 25);
  await step(page, 100);
  for (let guard = 0; guard < 5 && (await state(page)).overlay === 'levelUp'; guard++) {
    await pickUpgrade(page, 0);
    await step(page, 100);
  }
  const s = await state(page);
  expect(s.level).toBe(4);
  expect(s.xp).toBe(25);
  expect(s.xpToNext).toBe(50);
  expect(s.xp / s.xpToNext).toBe(0.5);
});

test('AC-3: grantXp(totalXpToReach(5)) from a fresh run opens exactly 4 level-ups', async ({
  page,
}) => {
  await open(page);
  await grantXp(page, totalXpToReach(5));
  await step(page, 100);
  let s = await state(page);
  expect(s.level).toBe(5);
  expect(s.xp).toBe(0);
  expect(s.overlay).toBe('levelUp');
  for (let pick = 0; pick < 4; pick++) {
    expect((await state(page)).overlay, `before pick ${pick + 1}`).toBe('levelUp');
    await pickUpgrade(page, 0);
    await step(page, 1);
  }
  s = await state(page);
  expect(s.overlay).toBeNull();
  expect(s.level).toBe(5);
});

test('AC-3: one XP short of totalXpToReach(5) is level 4 with 49 XP toward the next', async ({
  page,
}) => {
  await open(page);
  await grantXp(page, totalXpToReach(5) - 1);
  await step(page, 100);
  const s = await state(page);
  expect(s.level).toBe(4);
  expect(s.xp).toBe(xpToNext(4) - 1);
  expect(s.xpToNext).toBe(50);
});
