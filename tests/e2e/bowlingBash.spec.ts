import { expect, test } from '@playwright/test';
import { step } from './helpers/runHooks';
import { spawnWithHp } from './helpers/bash';
import { openSpearRun, rootEnemies, spawnRooted } from './helpers/spear';
import { FRAME_MS, HUGE_HP, poolState, skillOf } from './helpers/knightPool';

// Slice 19c AC-1 (Bowling Bash) and the AC-6 launch-trail counter. Common setup:
// ?test=1&seed=1&class=knight, Bash off, spawning off, pickup off, invincible, player idle at
// (0, 0). Enemies are rooted: a knockback still moves a rooted enemy (an outside force).

const PUSH_DONE_MS = 250; // the knockback lasts 150 ms; the cooldown (1600 ms) is far longer
const NEAR = 25; // "about": separation between neighbours shifts a pushed enemy by a few px

test.describe('AC-1: Bowling Bash', () => {
  test('AC-1: L1 stats in state(): 25 damage, 1600 ms, reach 80, 1 target', async ({ page }) => {
    await openSpearRun(page, [['bowlingBash', 1]]);
    const skill = await skillOf(page, 'bowlingBash');
    expect(skill.level).toBe(1);
    expect(skill.damage).toBe(25);
    expect(skill.cooldownMs).toBe(1600);
    expect(skill.range).toBe(80);
    expect(skill.count).toBe(1);
  });

  test('AC-1: the target (50 px) takes 25 and ends about 160 px further right; the walkers at 120 and 180 take 25 and are pushed about 40 px right; the fourth (120 right, 60 down) takes nothing', async ({
    page,
  }) => {
    await openSpearRun(page, [['bowlingBash', 1]]);
    await spawnRooted(page, [
      { type: 'walker', x: 50, y: 0, hp: 100 },
      { type: 'walker', x: 120, y: 0, hp: 100 },
      { type: 'walker', x: 180, y: 0, hp: 100 },
      { type: 'walker', x: 120, y: 60, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    await step(page, PUSH_DONE_MS);
    const s = await poolState(page);
    expect(s.strikes!.fired).toBe(1);
    const list = s.enemyList;
    expect(list.map((enemy) => enemy.hp)).toEqual([75, 75, 75, 100]);
    expect(Math.abs(list[0]!.x - 210)).toBeLessThan(NEAR);
    expect(Math.abs(list[1]!.x - 160)).toBeLessThan(NEAR);
    expect(Math.abs(list[2]!.x - 220)).toBeLessThan(NEAR);
    for (const enemy of list.slice(0, 3)) expect(Math.abs(enemy.y)).toBeLessThan(NEAR);
    expect(list[3]!.x).toBeCloseTo(120, 0);
    expect(list[3]!.y).toBeCloseTo(60, 0);
  });

  test('AC-1: every enemy is hit at most once per cast (a second cast needs the 1600 ms cooldown)', async ({
    page,
  }) => {
    await openSpearRun(page, [['bowlingBash', 1]]);
    await spawnRooted(page, [
      { type: 'walker', x: 50, y: 0, hp: 100 },
      { type: 'walker', x: 120, y: 0, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    await step(page, 1000);
    const s = await poolState(page);
    expect(s.strikes!.fired).toBe(1);
    expect(s.enemyList.map((enemy) => enemy.hp)).toEqual([75, 75]);
  });

  test('AC-1: no target within reach (reach 80, enemy at 90): no cast and the cooldown stays ready (it fires on the first frame one steps in reach)', async ({
    page,
  }) => {
    await openSpearRun(page, [['bowlingBash', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 90, y: 0, hp: HUGE_HP }]);
    await step(page, 3000);
    expect((await poolState(page)).strikes!.fired).toBe(0);
    expect((await poolState(page)).enemyList[0]!.hp).toBe(HUGE_HP);
    await spawnRooted(page, [{ type: 'walker', x: 70, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    expect((await poolState(page)).strikes!.fired).toBe(1);
  });

  test('AC-1: reach is centre to centre: 81 px is out, 79 px is in', async ({ page }) => {
    await openSpearRun(page, [['bowlingBash', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 81, y: 0, hp: HUGE_HP }]);
    await step(page, 200);
    expect((await poolState(page)).strikes!.fired).toBe(0);
    await spawnRooted(page, [{ type: 'walker', x: 0, y: 79, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    expect((await poolState(page)).strikes!.fired).toBe(1);
  });

  test('AC-1: the target is launched straight away from the player in any direction (a target below is launched down)', async ({
    page,
  }) => {
    await openSpearRun(page, [['bowlingBash', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 0, y: 50, hp: 100 }]);
    await step(page, FRAME_MS);
    await step(page, PUSH_DONE_MS);
    const target = (await poolState(page)).enemyList[0]!;
    expect(Math.abs(target.y - 210)).toBeLessThan(NEAR);
    expect(Math.abs(target.x)).toBeLessThan(NEAR);
    expect(target.hp).toBe(75);
  });

  test('AC-1: a boss target is launched only a quarter as far (about 40 px, not 160) and a walker 120 px past it is not on its short path', async ({
    page,
  }) => {
    await openSpearRun(page, [['bowlingBash', 1]]);
    expect(await spawnWithHp(page, 'boss', 1, { x: 70, y: 0 })).toBe(1);
    expect(await spawnWithHp(page, 'walker', 1, { x: 190, y: 0 }, 100)).toBe(1);
    await rootEnemies(page, true);
    await step(page, FRAME_MS);
    await step(page, PUSH_DONE_MS);
    const s = await poolState(page);
    expect(s.strikes!.fired).toBe(1);
    expect(s.boss!.alive).toBe(true);
    expect(Math.abs(s.boss!.x - 110)).toBeLessThan(15);
    expect(s.enemyList[0]!.hp).toBe(100);
  });

  test('AC-1: L2 +8 damage, L4 -20 % cooldown, L5 launches 2 targets (state values)', async ({
    page,
  }) => {
    await openSpearRun(page, [['bowlingBash', 5]]);
    const skill = await skillOf(page, 'bowlingBash');
    expect(skill.level).toBe(5);
    expect(skill.damage).toBe(33);
    expect(skill.cooldownMs).toBeCloseTo(1280, 3);
    expect(skill.count).toBe(2);
  });

  test('AC-1: L5 launches the 2 nearest enemies, each away from the player on its own line, and both paths push their bystanders', async ({
    page,
  }) => {
    await openSpearRun(page, [['bowlingBash', 5]]);
    await spawnRooted(page, [
      { type: 'walker', x: 50, y: 0, hp: 100 }, // target 1, launched right 200 px
      { type: 'walker', x: 0, y: 60, hp: 100 }, // target 2, launched down 200 px
      { type: 'walker', x: 150, y: 0, hp: 100 }, // on path 1
      { type: 'walker', x: 0, y: 150, hp: 100 }, // on path 2
      { type: 'walker', x: -150, y: 0, hp: 100 }, // on neither path
    ]);
    await step(page, FRAME_MS);
    await step(page, PUSH_DONE_MS);
    const s = await poolState(page);
    expect(s.strikes!.fired).toBe(1);
    expect(s.enemyList.map((enemy) => enemy.hp)).toEqual([67, 67, 67, 67, 100]);
    expect(Math.abs(s.enemyList[0]!.x - 250)).toBeLessThan(NEAR);
    expect(Math.abs(s.enemyList[1]!.y - 260)).toBeLessThan(NEAR);
    expect(Math.abs(s.enemyList[2]!.x - 190)).toBeLessThan(NEAR);
    expect(Math.abs(s.enemyList[3]!.y - 190)).toBeLessThan(NEAR);
    expect(s.enemyList[4]!.x).toBeCloseTo(-150, 0);
  });

  test('AC-1: at L5 an enemy on both paths, and a target standing on the other path, are each hit once per cast', async ({
    page,
  }) => {
    await openSpearRun(page, [['bowlingBash', 5]]);
    // Target 1 (50, 0) lies on target 2's path and the walker (80, 22) lies on both paths.
    await spawnRooted(page, [
      { type: 'walker', x: 50, y: 0, hp: 100 },
      { type: 'walker', x: 50, y: 30, hp: 100 },
      { type: 'walker', x: 80, y: 22, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    await step(page, PUSH_DONE_MS);
    const s = await poolState(page);
    expect(s.strikes!.fired).toBe(1);
    expect(s.enemyList.map((enemy) => enemy.hp)).toEqual([67, 67, 67]);
  });

  test('AC-1: the cooldown starts at the cast (a second cast after 1600 ms on a new target)', async ({
    page,
  }) => {
    await openSpearRun(page, [['bowlingBash', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 50, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    await step(page, PUSH_DONE_MS);
    await spawnRooted(page, [{ type: 'walker', x: 0, y: 60, hp: HUGE_HP }]);
    await step(page, 1200);
    expect((await poolState(page)).strikes!.fired).toBe(1);
    await step(page, 300);
    expect((await poolState(page)).strikes!.fired).toBe(2);
  });
});

test.describe('AC-6: Bowling Bash look counters', () => {
  test('AC-6: a launch dust trail appears on the cast and none remain 300 ms later', async ({
    page,
  }) => {
    await openSpearRun(page, [['bowlingBash', 1]]);
    expect((await poolState(page)).strikes!.launchTrailsVisible).toBe(0);
    await spawnRooted(page, [{ type: 'walker', x: 50, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    expect((await poolState(page)).strikes!.launchTrailsVisible).toBeGreaterThanOrEqual(1);
    await step(page, 300);
    expect((await poolState(page)).strikes!.launchTrailsVisible).toBe(0);
  });

  test('AC-6: L5 shows one trail per launched target (2)', async ({ page }) => {
    await openSpearRun(page, [['bowlingBash', 5]]);
    await spawnRooted(page, [
      { type: 'walker', x: 50, y: 0, hp: HUGE_HP },
      { type: 'walker', x: 0, y: 60, hp: HUGE_HP },
    ]);
    await step(page, FRAME_MS);
    expect((await poolState(page)).strikes!.launchTrailsVisible).toBe(2);
  });
});
