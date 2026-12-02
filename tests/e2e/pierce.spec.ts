import { expect, test, type Page } from '@playwright/test';
import { step } from './helpers/runHooks';
import { spawnWithHp } from './helpers/bash';
import {
  FRAME_MS,
  HUGE_HP,
  openSpearRun,
  rootEnemies,
  skillState,
  spawnRooted,
  spearState,
} from './helpers/spear';

// Slice 19b AC-2: Pierce (strike, spear family, hits by enemy size). Setup: ?test=1&seed=1&class=knight,
// Bash off, spawning off, pickup off, invincible, player idle at (0, 0), rooted enemies.

test.describe('AC-2: Pierce hit count by size', () => {
  test('AC-2: Pierce L1 stats in state(): 8 damage, 1200 ms, reach 90', async ({ page }) => {
    await openSpearRun(page, [['pierce', 1]]);
    const skill = await skillState(page, 'pierce');
    expect(skill.damage).toBe(8);
    expect(skill.cooldownMs).toBe(1200);
    expect(skill.range).toBe(90);
    expect(skill.count).toBe(1);
  });

  test('AC-2: a walker at 50 px takes 1 hit (8): 92 HP and one damage number', async ({ page }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 50, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    const s = await spearState(page);
    expect(s.enemyList[0]!.hp).toBe(92);
    expect(s.feel!.damageNumbers).toBe(1);
    expect(s.strikes!.fired).toBe(1);
  });

  test('AC-2: a swarmer (small) also takes 1 hit', async ({ page }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [{ type: 'swarmer', x: 50, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    expect((await spearState(page)).enemyList[0]!.hp).toBe(92);
  });

  test('AC-2: a brute (medium) at 50 px takes 2 hits (16): two damage numbers', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [{ type: 'brute', x: 50, y: 0, hp: 1000 }]);
    await step(page, FRAME_MS);
    const s = await spearState(page);
    expect(s.enemyList[0]!.hp).toBe(984);
    expect(s.feel!.damageNumbers).toBe(2);
  });

  test('AC-2: the boss (large) takes 3 hits (24): 776 HP and three separate damage numbers', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    expect(await spawnWithHp(page, 'boss', 1, { x: 80, y: 0 })).toBe(1);
    await rootEnemies(page, true);
    await step(page, FRAME_MS);
    const s = await spearState(page);
    expect(s.boss!.hp).toBe(776);
    expect(s.feel!.damageNumbers).toBe(3);
  });

  test('AC-2: one cast per cooldown: the second Pierce comes after 1200 ms, not before', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [{ type: 'brute', x: 50, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    await step(page, 1100);
    expect((await spearState(page)).strikes!.fired).toBe(1);
    await step(page, 200);
    const s = await spearState(page);
    expect(s.strikes!.fired).toBe(2);
    expect(s.enemyList[0]!.hp).toBeCloseTo(HUGE_HP - 32, 6);
  });

  test('AC-2: a target beyond 90 px (centre to centre) is never hit', async ({ page }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 91, y: 0, hp: 100 }]);
    await step(page, 2000);
    const s = await spearState(page);
    expect(s.strikes!.fired).toBe(0);
    expect(s.enemyList[0]!.hp).toBe(100);
  });
});

test.describe('AC-2: Pierce edge cases', () => {
  test('AC-2: if the first hit kills the enemy the rest are dropped: one damage number, one kill', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [{ type: 'brute', x: 50, y: 0, hp: 5 }]);
    await step(page, FRAME_MS);
    const s = await spearState(page);
    expect(s.kills).toBe(1);
    expect(s.enemyList).toHaveLength(0);
    expect(s.feel!.damageNumbers).toBe(1);
  });

  test('AC-2: a brute with 10 HP dies to the second hit (two numbers, one kill)', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [{ type: 'brute', x: 50, y: 0, hp: 10 }]);
    await step(page, FRAME_MS);
    const s = await spearState(page);
    expect(s.kills).toBe(1);
    expect(s.feel!.damageNumbers).toBe(2);
  });

  test('AC-2: other enemies near the target take nothing (no splash)', async ({ page }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [
      { type: 'walker', x: 50, y: 0, hp: 100 },
      { type: 'walker', x: 50, y: 40, hp: 100 },
      { type: 'walker', x: 85, y: 0, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    const s = await spearState(page);
    expect(s.enemyList.map((enemy) => enemy.hp)).toEqual([92, 100, 100]);
  });

  test('AC-2: Pierce draws a flash for its cast even with no splash (one flash, counter true)', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [{ type: 'brute', x: 50, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    const s = await spearState(page);
    expect(s.strikes!.fired).toBe(1);
    expect(s.strikes!.flashVisible).toBe(1);
  });

  test('AC-2: Pierce rolls no status (no Fatal Blow)', async ({ page }) => {
    await openSpearRun(page, [['pierce', 5]]);
    await spawnRooted(page, [{ type: 'brute', x: 50, y: 0, hp: HUGE_HP }]);
    await step(page, 3000);
    expect((await spearState(page)).strikes!.rolls).toBe(0);
  });
});

test.describe('AC-2: Pierce levels', () => {
  test('AC-2: L2 +3 dmg (11), L3 -20% cooldown (960), L4 +3 dmg (14), L5 +1 hit (count 2)', async ({
    page,
  }) => {
    for (const [level, expected] of [
      [2, { damage: 11, cooldownMs: 1200, count: 1 }],
      [3, { damage: 11, cooldownMs: 960, count: 1 }],
      [4, { damage: 14, cooldownMs: 960, count: 1 }],
      [5, { damage: 14, cooldownMs: 960, count: 2 }],
    ] as const) {
      await openSpearRun(page, [['pierce', level]]);
      const skill = await skillState(page, 'pierce');
      expect(skill.level, `level ${level}`).toBe(level);
      expect(skill.damage, `level ${level}`).toBe(expected.damage);
      expect(skill.cooldownMs, `level ${level}`).toBeCloseTo(expected.cooldownMs, 6);
      expect(skill.count, `level ${level}`).toBe(expected.count);
    }
  });

  test('AC-2: L5 adds one hit on every size: walker 2 hits (28), brute 3 hits (42), boss 4 hits (56)', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 5]]);
    await spawnRooted(page, [
      { type: 'walker', x: 50, y: 0, hp: 100 },
      { type: 'brute', x: -70, y: 0, hp: 1000 },
    ]);
    await step(page, FRAME_MS);
    let s = await spearState(page);
    // Pierce picks one target per cast: the nearest (the walker); the brute is out of its splash-less reach of effect.
    expect(s.enemyList[0]!.hp).toBe(100 - 2 * 14);
    expect(s.enemyList[1]!.hp).toBe(1000);

    await openSpearRun(page, [['pierce', 5]]);
    await spawnRooted(page, [{ type: 'brute', x: 50, y: 0, hp: 1000 }]);
    await step(page, FRAME_MS);
    s = await spearState(page);
    expect(s.enemyList[0]!.hp).toBe(1000 - 3 * 14);

    await openSpearRun(page, [['pierce', 5]]);
    expect(await spawnWithHp(page, 'boss', 1, { x: 80, y: 0 })).toBe(1);
    await rootEnemies(page, true);
    await step(page, FRAME_MS);
    s = await spearState(page);
    expect(s.boss!.hp).toBe(800 - 4 * 14);
    expect(s.feel!.damageNumbers).toBe(4);
  });
});

test.describe('AC-3: spear passives on Pierce', () => {
  test('AC-3: Peco Peco Ride L5: Pierce reach 117, a walker at 110 px is hit', async ({ page }) => {
    await openSpearRun(page, [
      ['pecoPecoRide', 5],
      ['pierce', 1],
    ]);
    expect((await skillState(page, 'pierce')).range).toBeCloseTo(117, 6);
    await spawnRooted(page, [{ type: 'walker', x: 110, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    expect((await spearState(page)).enemyList[0]!.hp).toBe(92);
  });
});

// QA MAJOR 1 (spec open question 2, the offset alternative): several hits on one enemy in the same
// frame must not stack their damage numbers. NEEDED INTERFACE: `state().feel.damageNumberYs`, the
// start y of each visible damage number, in the order shown.
interface FeelWithYs {
  damageNumbers: number;
  damageNumberYs: number[];
  newest: { startY: number } | null;
}

const feelOf = (page: Page): Promise<FeelWithYs> =>
  page.evaluate(() => (window.__test!.state() as unknown as { feel: FeelWithYs }).feel);

test.describe('AC-2: multi-hit damage numbers stagger', () => {
  test('AC-2: multi-hit numbers stagger: two Pierce hits on a brute start at least 8 px apart', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [{ type: 'brute', x: 50, y: 0, hp: HUGE_HP }]);
    for (let frame = 0; frame < 10 && (await spearState(page)).strikes!.fired < 1; frame++) {
      await step(page, FRAME_MS);
    }
    expect((await spearState(page)).strikes!.fired).toBe(1);
    const feel = await feelOf(page);
    expect(feel.damageNumbers).toBe(2);
    expect(feel.damageNumberYs).toHaveLength(2);
    expect(Math.abs(feel.damageNumberYs[0]! - feel.damageNumberYs[1]!)).toBeGreaterThanOrEqual(8);
    // Later numbers go up (smaller y), about 10 px per hit.
    expect(feel.damageNumberYs[1]!).toBeLessThan(feel.damageNumberYs[0]!);
  });

  test('AC-2: the boss takes 3 hits and its three numbers are each at least 8 px apart from the previous', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    expect(await spawnWithHp(page, 'boss', 1, { x: 80, y: 0 })).toBe(1);
    await rootEnemies(page, true);
    await step(page, FRAME_MS);
    const ys = (await feelOf(page)).damageNumberYs;
    expect(ys).toHaveLength(3);
    expect(ys[0]! - ys[1]!).toBeGreaterThanOrEqual(8);
    expect(ys[1]! - ys[2]!).toBeGreaterThanOrEqual(8);
  });

  test('AC-2: a single-hit Bash keeps its number position (no offset)', async ({ page }) => {
    await openSpearRun(page, [], { bashOn: true });
    await spawnRooted(page, [{ type: 'walker', x: 60, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    const feel = await feelOf(page);
    expect(feel.damageNumbers).toBe(1);
    expect(feel.damageNumberYs).toHaveLength(1);
    expect(feel.damageNumberYs[0]).toBe(feel.newest!.startY);
  });
});
