import { expect, test } from '@playwright/test';
import { step } from './helpers/runHooks';
import {
  FRAME_MS,
  HUGE_HP,
  openSpearRun,
  skillState,
  spawnRooted,
  spearState,
} from './helpers/spear';

// Slice 19b AC-1 (Spear Stab, kind `line`), AC-3 (Peco Peco Ride and Spear Mastery on it) and the
// AC-6 look counters. Common setup: ?test=1&seed=1&class=knight, Bash off, spawning off, pickup off,
// invincible, player idle at (0, 0). Enemies are rooted so only the thrust moves them (a knockback
// push still moves a rooted enemy: it is an outside force).

const PUSH_DONE_MS = 250; // the push lasts 150 ms; the cooldown (1500 ms) is far longer

const hpOf = async (page: Parameters<typeof spearState>[0]): Promise<number[]> =>
  (await spearState(page)).enemyList.map((enemy) => enemy.hp);

test.describe('AC-1: Spear Stab', () => {
  test('AC-1: one thrust hits the three walkers on the line (85 HP each, pushed 30 px right) and not the one 60 px below', async ({
    page,
  }) => {
    await openSpearRun(page, [['spearStab', 1]]);
    await spawnRooted(page, [
      { type: 'walker', x: 60, y: 0, hp: 100 },
      { type: 'walker', x: 120, y: 0, hp: 100 },
      { type: 'walker', x: 180, y: 0, hp: 100 },
      { type: 'walker', x: 120, y: 60, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    await step(page, PUSH_DONE_MS);
    const s = await spearState(page);
    expect(s.lines!.fired).toBe(1);
    expect(s.lines!.hits).toBe(3);
    const list = s.enemyList;
    expect(list).toHaveLength(4);
    expect(list.map((enemy) => enemy.hp)).toEqual([85, 85, 85, 100]);
    expect(list[0]!.x).toBeCloseTo(90, 0);
    expect(list[1]!.x).toBeCloseTo(150, 0);
    expect(list[2]!.x).toBeCloseTo(210, 0);
    for (const enemy of list.slice(0, 3)) expect(enemy.y).toBeCloseTo(0, 0);
    expect(list[3]!.x).toBeCloseTo(120, 0);
    expect(list[3]!.y).toBeCloseTo(60, 0);
  });

  test('AC-1: Spear Stab L1 stats in state(): 15 damage, 1500 ms, length 200, width 30', async ({
    page,
  }) => {
    await openSpearRun(page, [['spearStab', 1]]);
    const skill = await skillState(page, 'spearStab');
    expect(skill.level).toBe(1);
    expect(skill.damage).toBe(15);
    expect(skill.cooldownMs).toBe(1500);
    expect(skill.range).toBe(200);
    expect(skill.area).toBe(30);
    expect(skill.count).toBe(1);
  });

  test('AC-1: no enemy within 200 px: no thrust and the cooldown stays ready (it fires on the first frame one steps in range)', async ({
    page,
  }) => {
    await openSpearRun(page, [['spearStab', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 250, y: 0, hp: HUGE_HP }]);
    await step(page, 3000);
    let s = await spearState(page);
    expect(s.lines!.fired).toBe(0);
    expect(s.enemyList[0]!.hp).toBe(HUGE_HP);
    await spawnRooted(page, [{ type: 'walker', x: 150, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    s = await spearState(page);
    expect(s.lines!.fired).toBe(1);
  });

  test('AC-1: the target is range-limited by the enemy centre: 201 px is out, 199 px is in', async ({
    page,
  }) => {
    await openSpearRun(page, [['spearStab', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 201, y: 0, hp: 100 }]);
    await step(page, 200);
    expect((await spearState(page)).lines!.fired).toBe(0);
    await spawnRooted(page, [{ type: 'walker', x: 199, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    expect((await spearState(page)).lines!.fired).toBe(1);
  });

  test('AC-1: an enemy hit off-axis is pushed exactly along the thrust direction (x moves 30, y stays)', async ({
    page,
  }) => {
    await openSpearRun(page, [['spearStab', 1]]);
    // The target (80, 0) is the nearest centre; (150, 20) lies 20 px off the line, inside 15 + 14, and 70 px from it (no separation).
    await spawnRooted(page, [
      { type: 'walker', x: 80, y: 0, hp: 100 },
      { type: 'walker', x: 150, y: 20, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    await step(page, PUSH_DONE_MS);
    const list = (await spearState(page)).enemyList;
    expect(list.map((enemy) => enemy.hp)).toEqual([85, 85]);
    expect(list[0]!.x).toBeCloseTo(110, 0);
    expect(list[0]!.y).toBeCloseTo(0, 0);
    expect(list[1]!.x).toBeCloseTo(180, 0);
    expect(list[1]!.y).toBeCloseTo(20, 0); // pushed away from the player it would have gone sideways too
  });

  test('AC-1: an enemy off-axis on the other side is also pushed along the line, not away from the player', async ({
    page,
  }) => {
    await openSpearRun(page, [['spearStab', 1]]);
    await spawnRooted(page, [
      { type: 'walker', x: 80, y: 0, hp: 100 },
      { type: 'walker', x: 140, y: -25, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    await step(page, PUSH_DONE_MS);
    const second = (await spearState(page)).enemyList[1]!;
    expect(second.hp).toBe(85);
    expect(second.x).toBeCloseTo(170, 0);
    expect(second.y).toBeCloseTo(-25, 0);
  });

  test('AC-1: an enemy behind the player is not hit', async ({ page }) => {
    await openSpearRun(page, [['spearStab', 1]]);
    await spawnRooted(page, [
      { type: 'walker', x: 40, y: 0, hp: 100 },
      { type: 'walker', x: -50, y: 0, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    await step(page, PUSH_DONE_MS);
    const list = (await spearState(page)).enemyList;
    expect(list.map((enemy) => enemy.hp)).toEqual([85, 100]);
    expect(list[1]!.x).toBeCloseTo(-50, 0);
  });

  test('AC-1: a thrust draws no RNG (no status rolls)', async ({ page }) => {
    await openSpearRun(page, [['spearStab', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 60, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    expect((await spearState(page)).lines!.rolls).toBe(0);
  });

  test('AC-1: the cooldown is 1500 ms: a second thrust only after it', async ({ page }) => {
    await openSpearRun(page, [['spearStab', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 60, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    expect((await spearState(page)).lines!.fired).toBe(1);
    await step(page, 1300);
    expect((await spearState(page)).lines!.fired).toBe(1);
    await step(page, 400);
    expect((await spearState(page)).lines!.fired).toBe(2);
    expect((await hpOf(page))[0]).toBeCloseTo(HUGE_HP - 30, 6);
  });
});

test.describe('AC-1: Spear Stab levels', () => {
  test('AC-1: L2 +5 damage (20), L3 +40 length (240), L4 -20% cooldown (1200), L5 +1 thrust', async ({
    page,
  }) => {
    for (const [level, expected] of [
      [2, { damage: 20, range: 200, cooldownMs: 1500, count: 1 }],
      [3, { damage: 20, range: 240, cooldownMs: 1500, count: 1 }],
      [4, { damage: 20, range: 240, cooldownMs: 1200, count: 1 }],
      [5, { damage: 20, range: 240, cooldownMs: 1200, count: 2 }],
    ] as const) {
      await openSpearRun(page, [['spearStab', level]]);
      const skill = await skillState(page, 'spearStab');
      expect(skill.level, `level ${level}`).toBe(level);
      expect(skill.damage, `level ${level}`).toBe(expected.damage);
      expect(skill.range, `level ${level}`).toBe(expected.range);
      expect(skill.cooldownMs, `level ${level}`).toBeCloseTo(expected.cooldownMs, 6);
      expect(skill.count, `level ${level}`).toBe(expected.count);
    }
  });

  test('AC-1: L5 with one enemy in range makes one thrust only (one hit of 20)', async ({
    page,
  }) => {
    await openSpearRun(page, [['spearStab', 5]]);
    await spawnRooted(page, [{ type: 'walker', x: 60, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    const s = await spearState(page);
    expect(s.lines!.hits).toBe(1);
    expect(s.enemyList[0]!.hp).toBe(80);
  });

  test('AC-1: L5 second thrust aims at the second-nearest enemy: two enemies in different directions are each hit once', async ({
    page,
  }) => {
    await openSpearRun(page, [['spearStab', 5]]);
    await spawnRooted(page, [
      { type: 'walker', x: 60, y: 0, hp: 100 },
      { type: 'walker', x: 0, y: 120, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    const s = await spearState(page);
    expect(s.enemyList.map((enemy) => enemy.hp)).toEqual([80, 80]);
    expect(s.lines!.hits).toBe(2);
  });

  test('AC-1: L5 an enemy on both lines is hit once per cast (80 HP, not 60)', async ({ page }) => {
    await openSpearRun(page, [['spearStab', 5]]);
    // Both thrusts point right: the nearest at 60 px and the second-nearest at 100 px lie on both lines.
    await spawnRooted(page, [
      { type: 'walker', x: 60, y: 0, hp: 100 },
      { type: 'walker', x: 100, y: 0, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    const s = await spearState(page);
    expect(s.enemyList.map((enemy) => enemy.hp)).toEqual([80, 80]);
    expect(s.lines!.hits).toBe(2);
    expect(s.lines!.fired).toBe(1);
  });

  test('AC-1: L5 with two thrusts, an enemy hit by only the second line is still hit (both targets are picked before any damage)', async ({
    page,
  }) => {
    await openSpearRun(page, [['spearStab', 5]]);
    // The nearest (1 HP) dies to its hit; the second-nearest must still have been targeted.
    await spawnRooted(page, [
      { type: 'walker', x: 60, y: 0, hp: 1 },
      { type: 'walker', x: 0, y: 100, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    const s = await spearState(page);
    expect(s.kills).toBe(1);
    expect(s.enemyList).toHaveLength(1);
    expect(s.enemyList[0]!.hp).toBe(80);
  });
});

test.describe('AC-3: spear passives on Spear Stab', () => {
  test('AC-3: Peco Peco Ride L5: Spear Stab length 260 and a walker at 250 px is hit', async ({
    page,
  }) => {
    await openSpearRun(page, [
      ['pecoPecoRide', 5],
      ['spearStab', 1],
    ]);
    const skill = await skillState(page, 'spearStab');
    expect(skill.range).toBeCloseTo(260, 6);
    await spawnRooted(page, [{ type: 'walker', x: 250, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    const s = await spearState(page);
    expect(s.lines!.fired).toBe(1);
    expect(s.enemyList[0]!.hp).toBe(85);
  });

  test('AC-3: without Peco Peco Ride a walker at 250 px is out of reach', async ({ page }) => {
    await openSpearRun(page, [['spearStab', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 250, y: 0, hp: 100 }]);
    await step(page, 500);
    expect((await spearState(page)).lines!.fired).toBe(0);
  });

  test('AC-3: Peco Peco Ride L5 raises the Knight move speed 150 to 187.5 px/s', async ({
    page,
  }) => {
    await openSpearRun(page, [['pecoPecoRide', 5]]);
    const s = await spearState(page);
    expect(s.passives!.pecoPecoRide).toBe(5);
    expect(s.player!.speed).toBeCloseTo(187.5, 6);
  });

  test('AC-3: Spear Mastery L5: Spear Stab L1 deals 21', async ({ page }) => {
    await openSpearRun(page, [
      ['spearMastery', 5],
      ['spearStab', 1],
    ]);
    expect((await skillState(page, 'spearStab')).damage).toBeCloseTo(21, 6);
    await spawnRooted(page, [{ type: 'walker', x: 60, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    expect((await spearState(page)).enemyList[0]!.hp).toBeCloseTo(79, 6);
  });

  test('AC-3: Spear Mastery leaves Bash unchanged (20 damage)', async ({ page }) => {
    await openSpearRun(page, [['spearMastery', 5]], { bashOn: true });
    expect((await skillState(page, 'bash')).damage).toBe(20);
  });
});

test.describe('AC-6: line look counters', () => {
  test('AC-6: one look is visible right after a thrust and none remain after 300 ms', async ({
    page,
  }) => {
    await openSpearRun(page, [['spearStab', 1]]);
    expect((await spearState(page)).lines!.looksVisible).toBe(0);
    await spawnRooted(page, [{ type: 'walker', x: 60, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    expect((await spearState(page)).lines!.looksVisible).toBe(1);
    await step(page, 300);
    expect((await spearState(page)).lines!.looksVisible).toBe(0);
  });

  test('AC-6: lines counters are null-safe: all zero before the first cast', async ({ page }) => {
    await openSpearRun(page, [['spearStab', 1]]);
    const s = await spearState(page);
    expect(s.lines).toEqual({ fired: 0, rolls: 0, hits: 0, looksVisible: 0 });
  });
});
