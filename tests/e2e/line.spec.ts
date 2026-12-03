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

// Slice 19b AC-1 (line kind), AC-3 (Peco Peco Ride and Spear Mastery on it) and the AC-6 look
// counters, moved from Spear Stab to Pierce by slice 42b (Pierce is now the spear line skill: 3
// thrusts 60 ms apart, 7 dmg each, 160 px, no push). Common setup: ?test=1&seed=1&class=knight,
// Bash off, spawning off, pickup off, invincible, player idle at (0, 0). Enemies are rooted.

/** The cast frame plus every thrust (60 ms apart) has landed after this long. */
const SEQUENCE_DONE_MS = 150;

test.describe('AC-1: Pierce on a line', () => {
  test('AC-1: three thrusts hit the three walkers on the line 7 each, then 21 each, none pushed; the one 60 px behind is untouched', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [
      { type: 'walker', x: 60, y: 0, hp: 100 },
      { type: 'walker', x: 100, y: 0, hp: 100 },
      { type: 'walker', x: 140, y: 0, hp: 100 },
      { type: 'walker', x: -60, y: 0, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    let s = await spearState(page);
    expect(s.lines!.fired).toBe(1);
    expect(s.enemyList.map((enemy) => enemy.hp)).toEqual([93, 93, 93, 100]);
    await step(page, SEQUENCE_DONE_MS);
    s = await spearState(page);
    expect(s.enemyList.map((enemy) => enemy.hp)).toEqual([79, 79, 79, 100]);
    expect(s.lines!.hits).toBe(9);
    expect(s.lines!.fired).toBe(1);
    expect(s.enemyList.map((enemy) => enemy.x)).toEqual([60, 100, 140, -60]);
  });

  test('AC-1: Pierce L1 stats in state(): 7 damage, 1200 ms, length 160, width 30, 3 thrusts', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    const skill = await skillState(page, 'pierce');
    expect(skill.level).toBe(1);
    expect(skill.damage).toBe(7);
    expect(skill.cooldownMs).toBe(1200);
    expect(skill.range).toBe(160);
    expect(skill.area).toBe(30);
    expect(skill.count).toBe(3);
  });

  test('AC-1: the length is measured to the enemy centre: 161 px is out (ready), 159 px is in', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 161, y: 0, hp: 100 }]);
    await step(page, 200);
    expect((await spearState(page)).lines!.fired).toBe(0);
    await spawnRooted(page, [{ type: 'walker', x: 159, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    expect((await spearState(page)).lines!.fired).toBe(1);
  });

  test('AC-1: an enemy 20 px off the line (inside the width) is hit by every thrust and not moved', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    // The target (80, 0) is the nearest centre; (120, 20) lies 20 px off the line, inside 15 + 14.
    await spawnRooted(page, [
      { type: 'walker', x: 80, y: 0, hp: 100 },
      { type: 'walker', x: 120, y: 20, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    await step(page, SEQUENCE_DONE_MS);
    const list = (await spearState(page)).enemyList;
    expect(list.map((enemy) => enemy.hp)).toEqual([79, 79]);
    expect(list[0]!.x).toBeCloseTo(80, 0);
    expect(list[1]!.x).toBeCloseTo(120, 0);
    expect(list[1]!.y).toBeCloseTo(20, 0);
  });

  test('AC-1: an enemy outside the width (60 px below the line) is not hit', async ({ page }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [
      { type: 'walker', x: 80, y: 0, hp: 100 },
      { type: 'walker', x: 80, y: 60, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    await step(page, SEQUENCE_DONE_MS);
    expect((await spearState(page)).enemyList.map((enemy) => enemy.hp)).toEqual([79, 100]);
  });

  test('AC-1: Pierce has one line: with enemies in two directions only the nearest one is hit (21), the other is untouched', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [
      { type: 'walker', x: 60, y: 0, hp: 100 },
      { type: 'walker', x: 0, y: 100, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    await step(page, SEQUENCE_DONE_MS);
    const s = await spearState(page);
    expect(s.enemyList.map((enemy) => enemy.hp)).toEqual([79, 100]);
    expect(s.lines!.hits).toBe(3);
  });

  test('AC-1: the line direction is fixed at the cast: a target killed by thrust 1 does not stop the later thrusts on its line', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [
      { type: 'walker', x: 60, y: 0, hp: 5 },
      { type: 'walker', x: 120, y: 0, hp: 100 },
      { type: 'walker', x: 0, y: 100, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    await step(page, SEQUENCE_DONE_MS);
    const s = await spearState(page);
    expect(s.kills).toBe(1);
    expect(s.enemyList.map((enemy) => enemy.hp)).toEqual([79, 100]);
    expect(s.lines!.hits).toBe(1 + 3);
  });

  test('AC-1: an enemy behind the player is not hit', async ({ page }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [
      { type: 'walker', x: 40, y: 0, hp: 100 },
      { type: 'walker', x: -50, y: 0, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    await step(page, SEQUENCE_DONE_MS);
    const list = (await spearState(page)).enemyList;
    expect(list.map((enemy) => enemy.hp)).toEqual([79, 100]);
    expect(list[1]!.x).toBeCloseTo(-50, 0);
  });

  test('AC-1: a Pierce cast draws no RNG (no status rolls)', async ({ page }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 60, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    await step(page, SEQUENCE_DONE_MS);
    expect((await spearState(page)).lines!.rolls).toBe(0);
  });

  test('AC-1: the cooldown is 1200 ms from the cast frame: the second cast comes after it, not before', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 60, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    expect((await spearState(page)).lines!.fired).toBe(1);
    await step(page, 1100);
    expect((await spearState(page)).lines!.fired).toBe(1);
    await step(page, 200);
    expect((await spearState(page)).lines!.fired).toBe(2);
    await step(page, 200);
    expect((await spearState(page)).enemyList[0]!.hp).toBeCloseTo(HUGE_HP - 42, 6);
  });
});

test.describe('AC-2: Pierce length and readiness', () => {
  test('AC-2: L1: a walker at 175 px takes nothing in 1300 ms and Pierce stays ready; at 150 px it takes 21', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 175, y: 0, hp: 100 }]);
    await step(page, 1300);
    let s = await spearState(page);
    expect(s.enemyList[0]!.hp).toBe(100);
    expect(s.lines!.fired).toBe(0);
    await spawnRooted(page, [{ type: 'walker', x: -150, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    await step(page, SEQUENCE_DONE_MS);
    s = await spearState(page);
    expect(s.lines!.fired).toBe(1);
    expect(s.enemyList.map((enemy) => enemy.hp)).toEqual([100, 79]);
  });

  test('AC-2: L3 (200 px): a walker at 190 px is hit by all 3 thrusts (30 at L3 damage 10; the spec text says 21, see report)', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 3]]);
    expect((await skillState(page, 'pierce')).range).toBe(200);
    await spawnRooted(page, [{ type: 'walker', x: 190, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    await step(page, SEQUENCE_DONE_MS);
    // L2 added +3 damage, so at L3 each thrust is 10: three thrusts take 30.
    expect(100 - (await spearState(page)).enemyList[0]!.hp).toBe(30);
  });

  test('AC-2: Pierce does not cast again before its 3 thrusts are done (one cast, three thrust passes in the first 150 ms)', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 60, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    await step(page, SEQUENCE_DONE_MS);
    const s = await spearState(page);
    expect(s.lines!.fired).toBe(1);
    expect(s.lines!.hits).toBe(3);
  });
});

test.describe('AC-2/AC-3: Pierce levels', () => {
  test('AC-2: L2 +3 damage (10), L3 +40 length (200), L4 -20% cooldown (960), L5 +1 thrust (4)', async ({
    page,
  }) => {
    for (const [level, expected] of [
      [2, { damage: 10, range: 160, cooldownMs: 1200, count: 3 }],
      [3, { damage: 10, range: 200, cooldownMs: 1200, count: 3 }],
      [4, { damage: 10, range: 200, cooldownMs: 960, count: 3 }],
      [5, { damage: 10, range: 200, cooldownMs: 960, count: 4 }],
    ] as const) {
      await openSpearRun(page, [['pierce', level]]);
      const skill = await skillState(page, 'pierce');
      expect(skill.level, `level ${level}`).toBe(level);
      expect(skill.damage, `level ${level}`).toBe(expected.damage);
      expect(skill.range, `level ${level}`).toBe(expected.range);
      expect(skill.cooldownMs, `level ${level}`).toBeCloseTo(expected.cooldownMs, 6);
      expect(skill.count, `level ${level}`).toBe(expected.count);
    }
  });

  test('AC-3: L5: one walker (HP 100) at 100 px took 40 (4 x 10) 200 ms after the cast, in 4 hits', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 5]]);
    await spawnRooted(page, [{ type: 'walker', x: 100, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    await step(page, 200);
    const s = await spearState(page);
    expect(s.enemyList[0]!.hp).toBe(60);
    expect(s.lines!.hits).toBe(4);
    expect(s.lines!.fired).toBe(1);
  });

  test('AC-3: L5 still has one line: with two enemies in different directions only the nearest takes the 4 hits', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 5]]);
    await spawnRooted(page, [
      { type: 'walker', x: 60, y: 0, hp: 100 },
      { type: 'walker', x: 0, y: 120, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    await step(page, 200);
    expect((await spearState(page)).enemyList.map((enemy) => enemy.hp)).toEqual([60, 100]);
  });

  test('AC-3: L5 an enemy on the line hit by all 4 thrusts is hit once per thrust, never twice in one thrust (40, not 80)', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 5]]);
    await spawnRooted(page, [
      { type: 'walker', x: 60, y: 0, hp: 100 },
      { type: 'walker', x: 100, y: 0, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    await step(page, 200);
    const s = await spearState(page);
    expect(s.enemyList.map((enemy) => enemy.hp)).toEqual([60, 60]);
    expect(s.lines!.hits).toBe(8);
  });
});

test.describe('AC-3: spear passives on Pierce', () => {
  test('AC-3: Peco Peco Ride L5: Pierce length 208 (160 x 1.3) and a walker at 200 px is hit', async ({
    page,
  }) => {
    await openSpearRun(page, [
      ['pecoPecoRide', 5],
      ['pierce', 1],
    ]);
    expect((await skillState(page, 'pierce')).range).toBeCloseTo(208, 6);
    await spawnRooted(page, [{ type: 'walker', x: 200, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    await step(page, SEQUENCE_DONE_MS);
    const s = await spearState(page);
    expect(s.lines!.fired).toBe(1);
    expect(s.enemyList[0]!.hp).toBe(79);
  });

  test('AC-3: without Peco Peco Ride a walker at 200 px is out of reach', async ({ page }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 200, y: 0, hp: 100 }]);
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

  test('AC-3: Spear Mastery L5: Pierce L1 deals 9.8 per thrust (7 x 1.4)', async ({ page }) => {
    await openSpearRun(page, [
      ['spearMastery', 5],
      ['pierce', 1],
    ]);
    expect((await skillState(page, 'pierce')).damage).toBeCloseTo(9.8, 6);
    await spawnRooted(page, [{ type: 'walker', x: 60, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    await step(page, SEQUENCE_DONE_MS);
    expect((await spearState(page)).enemyList[0]!.hp).toBeCloseTo(100 - 3 * 9.8, 6);
  });

  test('AC-3: Spear Mastery leaves Bash unchanged (20 damage)', async ({ page }) => {
    await openSpearRun(page, [['spearMastery', 5]], { bashOn: true });
    expect((await skillState(page, 'bash')).damage).toBe(20);
  });
});

test.describe('AC-6: line look counters', () => {
  test('AC-6: one look is visible right after the cast frame, up to 3 jabs show during the sequence and none remain after 300 ms', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    expect((await spearState(page)).lines!.looksVisible).toBe(0);
    await spawnRooted(page, [{ type: 'walker', x: 60, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    expect((await spearState(page)).lines!.looksVisible).toBe(1);
    let peak = 1;
    for (let elapsed = 0; elapsed < 170; elapsed += FRAME_MS) {
      await step(page, FRAME_MS);
      peak = Math.max(peak, (await spearState(page)).lines!.looksVisible);
    }
    expect(peak).toBeGreaterThanOrEqual(2);
    expect(peak).toBeLessThanOrEqual(3);
    await step(page, 300);
    expect((await spearState(page)).lines!.looksVisible).toBe(0);
  });

  test('AC-6: lines counters are null-safe: all zero before the first cast', async ({ page }) => {
    await openSpearRun(page, [['pierce', 1]]);
    const s = await spearState(page);
    expect(s.lines).toEqual({ fired: 0, rolls: 0, hits: 0, looksVisible: 0, lastThrustTint: null });
  });
});
