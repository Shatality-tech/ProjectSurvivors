import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import {
  choiceIndex,
  grantXp,
  pickUpgrade,
  setInvincible,
  setUpgradePool,
  spawn,
  step,
} from './helpers/runHooks';
import { errorNameOf, setSkillOn, takeUpgrade, takeUpgradeTimes } from './helpers/loadout';
import { applyStatus, openForStatuses, statusState } from './helpers/statuses';

// Slice 14 (docs/slices/14-enemy-statuses.md). Common setup: ?test=1&seed=1, spawning off, Fire Bolt
// off, pickup off, player idle at (0, 0). Assertions only at step() boundaries.

/** Waits (real time, background loading) until all music tracks are cached, so state().audio matches across pages. */
const waitMusicLoaded = (p: Page) =>
  p.waitForFunction(() => {
    const loaded = window.__test?.state().audio?.loaded ?? [];
    return ['menu', 'battle', 'boss', 'forest'].every((key) => loaded.includes(key));
  });

const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

// ---------------------------------------------------------------------------------------------
// AC-1: freeze stops movement and contact damage
// ---------------------------------------------------------------------------------------------

test('AC-1: a frozen walker at (150, 0) does not move for 1000 ms, then chases after the freeze ends', async ({
  page,
}) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 150, y: 0 });
  expect(await applyStatus(page, 0, 'freeze')).toBe(1);
  const before = (await statusState(page)).enemyList[0]!;
  expect(before.x).toBeCloseTo(150, 3);

  await step(page, 1000);
  let s = await statusState(page);
  expect(distance(s.enemyList[0]!, before)).toBeLessThanOrEqual(0.5);
  expect(s.statuses.list[0]).toContain('freeze');

  await step(page, 1100); // 2100 ms after the apply: the 2000 ms freeze is over
  s = await statusState(page);
  expect(s.statuses.list[0]).not.toContain('freeze');
  const afterFreezeX = s.enemyList[0]!.x;
  await step(page, 500);
  s = await statusState(page);
  expect(s.enemyList[0]!.x).toBeLessThan(afterFreezeX - 20);
});

test('AC-1: a frozen walker on the player deals no contact damage; damage resumes after the freeze', async ({
  page,
}) => {
  await openForStatuses(page, '?test=1&seed=1', false);
  await spawn(page, 'walker', 1, { x: 0, y: 0 });
  await applyStatus(page, 0, 'freeze');
  await step(page, 1000);
  expect((await statusState(page)).player!.hp).toBe(100);

  await step(page, 1500); // 2500 ms after the apply
  expect((await statusState(page)).player!.hp).toBeLessThan(100);
});

test('AC-1: three walkers chasing through a frozen walker (arcade separation) do not move it', async ({
  page,
}) => {
  await openForStatuses(page, '?test=1&seed=1&sep=arcade');
  await spawn(page, 'walker', 1, { x: 150, y: 0 });
  expect(await applyStatus(page, 0, 'freeze')).toBe(1);
  await spawn(page, 'walker', 1, { x: 250, y: 0 });
  await spawn(page, 'walker', 1, { x: 250, y: 20 });
  await spawn(page, 'walker', 1, { x: 250, y: -20 });
  const before = (await statusState(page)).enemyList[0]!;

  await step(page, 1500);
  const s = await statusState(page);
  expect(s.enemyList).toHaveLength(4);
  expect(distance(s.enemyList[0]!, before)).toBeLessThanOrEqual(0.5);
  // The crowd really arrived at the frozen walker (they flow around it).
  const crowdXs = s.enemyList.slice(1).map((e) => e.x);
  expect(Math.min(...crowdXs)).toBeLessThan(230);
});

// ---------------------------------------------------------------------------------------------
// AC-2: freeze, sleep, stun and root rules
// ---------------------------------------------------------------------------------------------

test('AC-2: a brute frozen 10 000 ms stays frozen after 2 Magnum Break pulses; the 3rd ends the freeze', async ({
  page,
}) => {
  // Slice 17: Knight (Magnum Break left the Wizard). L2 (radius 105) and a brute at (20, 0): each
  // pulse pushes it 40 px, so the pulses land at 20, 60 and 100 px.
  await openForStatuses(page, '?test=1&seed=1&class=knight');
  await setSkillOn(page, false, 'bash');
  await takeUpgradeTimes(page, 'magnumBreak', 2);
  await spawn(page, 'brute', 1, { x: 20, y: 0 });
  expect(await applyStatus(page, 0, 'freeze', { durationMs: 10000 })).toBe(1);

  await step(page, 100); // pulse 1
  let s = await statusState(page);
  expect(s.enemyList[0]!.hp).toBeCloseTo(38, 6);
  expect(s.statuses.list[0]).toContain('freeze');

  await step(page, 2000); // pulse 2 (t = 2100)
  s = await statusState(page);
  expect(s.enemyList[0]!.hp).toBeCloseTo(26, 6);
  expect(s.statuses.list[0]).toContain('freeze');

  await step(page, 2000); // pulse 3 (t = 4100)
  s = await statusState(page);
  expect(s.enemyList[0]!.hp).toBeCloseTo(14, 6);
  expect(s.enemyList).toHaveLength(1);
  expect(s.statuses.list[0]).not.toContain('freeze');
});

test('AC-2: poison ticks never break a freeze (poison + freeze combine)', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'brute', 1, { x: 60, y: 0 });
  await applyStatus(page, 0, 'freeze', { durationMs: 10000 });
  await applyStatus(page, 0, 'poison', { durationMs: 3000, damagePerTick: 2 });
  await step(page, 2600);
  const s = await statusState(page);
  expect(s.enemyList[0]!.hp).toBeLessThan(50);
  expect(s.statuses.list[0]).toContain('freeze');
  expect(s.statuses.list[0]).toContain('poison');
});

test('AC-2: a stunned walker on the player deals no contact damage and does not move; stun ends after 1000 ms', async ({
  page,
}) => {
  await openForStatuses(page, '?test=1&seed=1', false);
  await spawn(page, 'walker', 1, { x: 0, y: 0 });
  await applyStatus(page, 0, 'stun');
  await step(page, 900);
  let s = await statusState(page);
  expect(s.player!.hp).toBe(100);
  expect(s.statuses.list[0]).toContain('stun');
  await step(page, 200);
  s = await statusState(page);
  expect(s.statuses.list[0]).not.toContain('stun');
});

test('AC-2: a sleeping walker on the player deals no contact damage', async ({ page }) => {
  await openForStatuses(page, '?test=1&seed=1', false);
  await spawn(page, 'walker', 1, { x: 0, y: 0 });
  await applyStatus(page, 0, 'sleep');
  await step(page, 1500);
  const s = await statusState(page);
  expect(s.player!.hp).toBe(100);
  expect(s.statuses.list[0]).toContain('sleep');
});

test('AC-2: a rooted walker does not move for 1800 ms but root does NOT block contact damage', async ({
  page,
}) => {
  await openForStatuses(page, '?test=1&seed=1', false);
  await spawn(page, 'walker', 1, { x: 150, y: 0 });
  await applyStatus(page, 0, 'root');
  await step(page, 1800);
  let s = await statusState(page);
  expect(s.enemyList[0]!.x).toBeCloseTo(150, 0);
  expect(s.statuses.list[0]).toContain('root');
  await step(page, 400);
  s = await statusState(page);
  expect(s.statuses.list[0]).not.toContain('root');
});

test('AC-2: a rooted walker on the player still deals contact damage', async ({ page }) => {
  await openForStatuses(page, '?test=1&seed=1', false);
  await spawn(page, 'walker', 1, { x: 0, y: 0 });
  await applyStatus(page, 0, 'root');
  await step(page, 100);
  expect((await statusState(page)).player!.hp).toBeLessThan(100);
});

// ---------------------------------------------------------------------------------------------
// AC-3: slow, blind and knockback
// ---------------------------------------------------------------------------------------------

test('AC-3: slow 0.3 moves a walker 70 % of the chase distance (49 px in 1000 ms)', async ({
  page,
}) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 200, y: 0 });
  await applyStatus(page, 0, 'slow', { strength: 0.3, durationMs: 2000 });
  await step(page, 1000);
  const s = await statusState(page);
  expect(200 - s.enemyList[0]!.x).toBeGreaterThan(49 - 1.5);
  expect(200 - s.enemyList[0]!.x).toBeLessThan(49 + 1.5);
});

test('AC-3: blind wanders at half speed perpendicular to the player direction, never toward it', async ({
  page,
}) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 200, y: 0 });
  await applyStatus(page, 0, 'blind', { durationMs: 3000 });
  await step(page, 1000);
  const s = await statusState(page);
  const walker = s.enemyList[0]!;
  expect(walker.x).toBeGreaterThanOrEqual(199.5);
  expect(Math.abs(walker.y)).toBeGreaterThan(35 - 1.5);
  expect(Math.abs(walker.y)).toBeLessThan(35 + 1.5);
});

test('AC-3: knockback 40 px moves a lone walker 40 px (+-1) straight away from the player, then it chases again', async ({
  page,
}) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 100, y: 0 });
  expect(await applyStatus(page, 0, 'knockback', { distance: 40 })).toBe(1);
  await step(page, 150);
  let s = await statusState(page);
  expect(Math.abs(s.enemyList[0]!.x - 140)).toBeLessThanOrEqual(1);
  expect(Math.abs(s.enemyList[0]!.y)).toBeLessThanOrEqual(1);

  await step(page, 500);
  s = await statusState(page);
  expect(s.enemyList[0]!.x).toBeLessThan(140 - 20);
});

test('AC-3: knockback away from a custom source point pushes along the line from the source', async ({
  page,
}) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 100, y: 0 });
  await applyStatus(page, 0, 'knockback', { distance: 40, sourceX: 100, sourceY: 50 });
  await step(page, 150);
  const s = await statusState(page);
  expect(Math.abs(s.enemyList[0]!.x - 100)).toBeLessThanOrEqual(1);
  expect(Math.abs(s.enemyList[0]!.y - -40)).toBeLessThanOrEqual(1);
});

test('AC-3: knockback pushes even a frozen walker', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 100, y: 0 });
  await applyStatus(page, 0, 'freeze');
  await applyStatus(page, 0, 'knockback', { distance: 40 });
  await step(page, 150);
  const s = await statusState(page);
  expect(Math.abs(s.enemyList[0]!.x - 140)).toBeLessThanOrEqual(1);
  expect(s.statuses.list[0]).toContain('freeze');
});

test('AC-3: the boss is pushed only 10 px by a 40 px knockback', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'boss', 1, { x: 300, y: 0 });
  expect(await applyStatus(page, 'boss', 'knockback', { distance: 40 })).toBe(1);
  await step(page, 150);
  const s = await statusState(page);
  expect(Math.abs(s.boss.x - 310)).toBeLessThanOrEqual(1);
});

// ---------------------------------------------------------------------------------------------
// AC-4: damage modifiers
// ---------------------------------------------------------------------------------------------

test('AC-4: vulnerable 0.2 turns a 12-damage Magnum Break pulse into 14.4', async ({ page }) => {
  await openForStatuses(page, '?test=1&seed=1&class=knight');
  await setSkillOn(page, false, 'bash');
  await takeUpgrade(page, 'magnumBreak');
  await spawn(page, 'brute', 1, { x: 60, y: 0 });
  await applyStatus(page, 0, 'vulnerable', { strength: 0.2, durationMs: 3000 });
  await step(page, 100);
  expect((await statusState(page)).enemyList[0]!.hp).toBeCloseTo(50 - 14.4, 6);
});

test('AC-4: vulnerable multiplies poison ticks too (2 per tick becomes 2.4)', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'brute', 1, { x: 300, y: 0 });
  await applyStatus(page, 0, 'vulnerable', { strength: 0.2, durationMs: 3000 });
  await applyStatus(page, 0, 'poison', { damagePerTick: 2, durationMs: 3000 });
  await step(page, 1100); // ticks at 500 and 1000
  expect((await statusState(page)).enemyList[0]!.hp).toBeCloseTo(50 - 2 * 2.4, 6);
});

test('AC-4: weakened 0.3 turns a walker contact hit of 8 into 5.6', async ({ page }) => {
  await openForStatuses(page, '?test=1&seed=1', false);
  await spawn(page, 'walker', 1, { x: 0, y: 0 });
  await applyStatus(page, 0, 'weakened', { strength: 0.3, durationMs: 3000 });
  await step(page, 100);
  expect((await statusState(page)).player!.hp).toBeCloseTo(100 - 5.6, 6);
});

test('AC-4: weakened 0.3 on the boss is half as strong: 30 contact damage becomes 25.5', async ({
  page,
}) => {
  await openForStatuses(page, '?test=1&seed=1', false);
  await spawn(page, 'boss', 1, { x: 0, y: 0 });
  expect(await applyStatus(page, 'boss', 'weakened', { strength: 0.3 })).toBe(1);
  await step(page, 100);
  expect((await statusState(page)).player!.hp).toBeCloseTo(100 - 25.5, 6);
});

test('AC-4: a poison tick that kills a walker counts the kill and drops its gem', async ({
  page,
}) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 300, y: 0 });
  await applyStatus(page, 0, 'poison', { damagePerTick: 2, durationMs: 3000 });
  await step(page, 2400); // 4 ticks: 10 - 8 = 2 hp left
  let s = await statusState(page);
  expect(s.kills).toBe(0);
  expect(s.enemyList).toHaveLength(1);
  expect(s.enemyList[0]!.hp).toBeCloseTo(2, 6);

  await step(page, 200); // the 5th tick at 2500 ms kills it
  s = await statusState(page);
  expect(s.kills).toBe(1);
  expect(s.enemyList).toHaveLength(0);
  expect(s.gems!.active).toBe(1);
});

test('AC-4: poison deals exactly 6 ticks of 2 over its 3000 ms on a brute', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'brute', 1, { x: 400, y: 0 });
  await applyStatus(page, 0, 'poison', { damagePerTick: 2, durationMs: 3000 });
  await step(page, 3200);
  const s = await statusState(page);
  expect(s.enemyList[0]!.hp).toBeCloseTo(50 - 12, 6);
  expect(s.statuses.list[0]).not.toContain('poison');
});

test('AC-4: a full-strength weakened walker (0 contact damage) is no contact: no shake, no hit window', async ({
  page,
}) => {
  await openForStatuses(page, '?test=1&seed=1', false);
  await spawn(page, 'walker', 1, { x: 0, y: 0 });
  await applyStatus(page, 0, 'weakened', { strength: 1 });
  await step(page, 100);
  let s = await statusState(page);
  expect(s.player!.hp).toBe(100);
  expect(s.feel!.shaking).toBe(false);
  expect(s.player!.invulnerable).toBe(false);

  await spawn(page, 'walker', 1, { x: 0, y: 0 });
  await step(page, 50);
  s = await statusState(page);
  expect(s.player!.hp).toBe(92);
});

// ---------------------------------------------------------------------------------------------
// AC-5: stacking, boss resistance, state shape, hook validation
// ---------------------------------------------------------------------------------------------

test('AC-5: a frozen boss keeps chasing and the hook reports 0 (immune)', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'boss', 1, { x: 300, y: 0 });
  expect(await applyStatus(page, 'boss', 'freeze')).toBe(0);
  await step(page, 1000);
  const s = await statusState(page);
  expect(s.boss.x).toBeLessThan(300 - 60);
  expect(s.statuses.boss).toEqual([]);
  expect(s.statuses.counts.freeze).toBe(0);
});

test('AC-5: the boss is immune to root, blind and sleep, but a stun applies', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'boss', 1, { x: 300, y: 0 });
  expect(await applyStatus(page, 'boss', 'root')).toBe(0);
  expect(await applyStatus(page, 'boss', 'blind')).toBe(0);
  expect(await applyStatus(page, 'boss', 'sleep')).toBe(0);
  expect(await applyStatus(page, 'boss', 'stun')).toBe(1);
  const s = await statusState(page);
  expect(s.statuses.boss).toEqual(['stun']);
  expect(s.statuses.counts.stun).toBe(1);
});

test('AC-5: state().statuses has one list per enemyList entry, in order, and counts per status', async ({
  page,
}) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 3, { x: 300, y: 0 });
  expect(await applyStatus(page, 'all', 'root')).toBe(3);
  expect(await applyStatus(page, 1, 'slow')).toBe(1);
  const s = await statusState(page);
  expect(s.statuses.list).toHaveLength(s.enemyList.length);
  expect(s.statuses.list[0]).toEqual(['root']);
  expect(s.statuses.list[1]).toEqual(['slow', 'root']);
  expect(s.statuses.list[2]).toEqual(['root']);
  expect(s.statuses.boss).toEqual([]);
  expect(s.statuses.counts.root).toBe(3);
  expect(s.statuses.counts.slow).toBe(1);
  expect(s.statuses.counts.freeze).toBe(0);
});

test('AC-5: reapplying stun extends to the later end (applied at 0 and 600 ms, ends at 1600 ms)', async ({
  page,
}) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 300, y: 0 });
  await applyStatus(page, 0, 'stun', { durationMs: 1000 });
  await step(page, 600);
  await applyStatus(page, 0, 'stun', { durationMs: 1000 });
  await step(page, 800); // t = 1400: past the first end, before the second
  expect((await statusState(page)).statuses.list[0]).toContain('stun');
  await step(page, 400); // t = 1800
  expect((await statusState(page)).statuses.list[0]).not.toContain('stun');
});

test('AC-5: the test hook rejects unknown option keys and non-object options with TypeError', async ({
  page,
}) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 300, y: 0 });
  expect(await errorNameOf(page, 'applyStatus', [0, 'freeze', { duration: 100 }])).toBe(
    'TypeError',
  );
  expect(await errorNameOf(page, 'applyStatus', [0, 'slow', { durationMs: 500, bogus: 1 }])).toBe(
    'TypeError',
  );
  expect(await errorNameOf(page, 'applyStatus', [0, 'freeze', null])).toBe('TypeError');
  expect(await errorNameOf(page, 'applyStatus', [0, 'freeze', 5])).toBe('TypeError');
  expect(await errorNameOf(page, 'applyStatus', [0, 'freeze', 'fast'])).toBe('TypeError');
});

test('AC-5: the test hook rejects bad input with the right error type', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 300, y: 0 });
  expect(await errorNameOf(page, 'applyStatus', [0, 'stoneCurse'])).toBe('TypeError');
  expect(await errorNameOf(page, 'applyStatus', [true, 'freeze'])).toBe('TypeError');
  expect(await errorNameOf(page, 'applyStatus', [0, 'knockback', { durationMs: 100 }])).toBe(
    'TypeError',
  );
  expect(await errorNameOf(page, 'applyStatus', [0, 'freeze', { strength: 0.5 }])).toBe(
    'TypeError',
  );
  expect(await errorNameOf(page, 'applyStatus', [0, 'slow', { damagePerTick: 2 }])).toBe(
    'TypeError',
  );
  expect(await errorNameOf(page, 'applyStatus', [0, 'poison', { distance: 5 }])).toBe('TypeError');
  expect(await errorNameOf(page, 'applyStatus', [5, 'freeze'])).toBe('RangeError');
  expect(await errorNameOf(page, 'applyStatus', ['boss', 'stun'])).toBe('RangeError');
  expect(await errorNameOf(page, 'applyStatus', [0, 'freeze', { durationMs: 0 }])).toBe(
    'RangeError',
  );
  expect(await errorNameOf(page, 'applyStatus', [0, 'freeze', { durationMs: 1.5 }])).toBe(
    'RangeError',
  );
  expect(await errorNameOf(page, 'applyStatus', [0, 'slow', { strength: 0 }])).toBe('RangeError');
  expect(await errorNameOf(page, 'applyStatus', [0, 'slow', { strength: 0.95 }])).toBe(
    'RangeError',
  );
  expect(await errorNameOf(page, 'applyStatus', [0, 'vulnerable', { strength: 1.5 }])).toBe(
    'RangeError',
  );
  expect(await errorNameOf(page, 'applyStatus', [0, 'freeze'])).toBe('none');
});

// ---------------------------------------------------------------------------------------------
// AC-6: lifecycle
// ---------------------------------------------------------------------------------------------

test('AC-6: a 2000 ms freeze survives a level-up overlay held for 5 s of stepping, then ends 2000 ms of unpaused time after it was applied', async ({
  page,
}) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 300, y: 0 });
  await applyStatus(page, 0, 'freeze', { durationMs: 2000 });
  await step(page, 500);

  await setUpgradePool(page, ['fireBolt']);
  const needed = (await statusState(page)).xpToNext;
  await grantXp(page, needed);
  await step(page, 100);
  let s = await statusState(page);
  expect(s.overlay).toBe('levelUp');
  const frozenAt = s.elapsedMs;

  await step(page, 5000); // held on the overlay
  s = await statusState(page);
  expect(s.elapsedMs).toBe(frozenAt);
  expect(s.statuses.list[0]).toContain('freeze');
  expect(s.enemyList[0]!.x).toBeCloseTo(300, 0);

  await pickUpgrade(page, await choiceIndex(page, 'fireBolt'));
  await step(page, 1000); // unpaused time since apply is now at most 1600 ms
  s = await statusState(page);
  expect(s.paused).toBe(false);
  expect(s.statuses.list[0]).toContain('freeze');

  await step(page, 700); // at least 2100 ms of unpaused time
  s = await statusState(page);
  expect(s.statuses.list[0]).not.toContain('freeze');
});

test('AC-6: a recycled enemy comes back with no statuses', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 1000, y: 0 }); // beyond the 900 px recycle radius
  await applyStatus(page, 0, 'freeze', { durationMs: 10000 });
  await applyStatus(page, 0, 'poison', { durationMs: 3000 });
  await step(page, 100);
  const s = await statusState(page);
  expect(s.enemies!.recycled).toBeGreaterThanOrEqual(1);
  expect(s.statuses.list[0]).toEqual([]);
  expect(s.statuses.counts.freeze).toBe(0);
  expect(s.statuses.counts.poison).toBe(0);
});

test('AC-6: a spawn into a slot freed by a poison kill starts with no statuses', async ({
  page,
}) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 300, y: 0 });
  await applyStatus(page, 0, 'freeze', { durationMs: 10000 });
  await applyStatus(page, 0, 'poison', { damagePerTick: 100, durationMs: 3000 });
  await step(page, 600);
  let s = await statusState(page);
  expect(s.kills).toBe(1);
  expect(s.enemyList).toHaveLength(0);

  await spawn(page, 'walker', 1, { x: 150, y: 0 });
  s = await statusState(page);
  expect(s.statuses.list).toEqual([[]]);
  expect(s.statuses.counts.freeze).toBe(0);
  const startX = s.enemyList[0]!.x;
  await step(page, 500);
  s = await statusState(page);
  expect(s.enemyList[0]!.x).toBeLessThan(startX - 20);
});

test('AC-6: two runs with the same seed and the same applyStatus calls give identical state()', async ({
  page,
  context,
}) => {
  const setup = async (p: Page): Promise<void> => {
    await openForStatuses(p);
    await waitMusicLoaded(p);
    await setInvincible(p, false);
    await spawn(p, 'walker', 4, { x: 200, y: 0 });
    await spawn(p, 'swarmer', 3, { x: -250, y: 60 });
    await spawn(p, 'brute', 1, { x: 0, y: 150 });
    await applyStatus(p, 0, 'slow');
    await applyStatus(p, 1, 'blind');
    await applyStatus(p, 2, 'knockback', { distance: 60 });
    await applyStatus(p, 3, 'poison', { damagePerTick: 3 });
    await applyStatus(p, 4, 'freeze');
    await applyStatus(p, 5, 'vulnerable');
    await applyStatus(p, 6, 'weakened');
    await applyStatus(p, 7, 'burn');
    await step(p, 1500);
    await applyStatus(p, 'all', 'stun', { durationMs: 500 });
    await step(p, 3000);
  };
  await setup(page);
  const first = await statusState(page);
  const second = await context.newPage();
  await setup(second);
  const other = await statusState(second);
  // A focus change between the pages would pause one of them (blur): fail clearly, not as a diff.
  expect(first.paused).toBe(false);
  expect(other.paused).toBe(false);
  expect(other).toEqual(first);
});
