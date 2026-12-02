import { expect, test } from '@playwright/test';
import { step } from './helpers/runHooks';
import { openSpearRun, spawnRooted } from './helpers/spear';
import { FRAME_MS, HUGE_HP, poolState, skillOf } from './helpers/knightPool';

// Slice 19c AC-3 (Spear Boomerang, kind `bounce`). Common setup: ?test=1&seed=1&class=knight,
// Bash off, spawning off, pickup off, invincible, player idle at (0, 0), rooted enemies.

test.describe('AC-3: Spear Boomerang', () => {
  test('AC-3: L1 stats in state(): 14 damage, 2000 ms, range 300, speed 500, 1 spear', async ({
    page,
  }) => {
    await openSpearRun(page, [['spearBoomerang', 1]]);
    const skill = await skillOf(page, 'spearBoomerang');
    expect(skill.level).toBe(1);
    expect(skill.damage).toBe(14);
    expect(skill.cooldownMs).toBe(2000);
    expect(skill.range).toBe(300);
    expect(skill.speed).toBe(500);
    expect(skill.count).toBe(1);
  });

  test('AC-3: one throw hits a rooted walker 100 px right twice (out and back: 72 HP left); the spear count is 1 during the flight and 0 after about 1.3 s', async ({
    page,
  }) => {
    await openSpearRun(page, [['spearBoomerang', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 100, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    let s = await poolState(page);
    expect(s.bounces!.thrown).toBe(1);
    expect(s.bounces!.active).toBe(1);
    await step(page, 500);
    s = await poolState(page);
    expect(s.bounces!.active).toBe(1);
    await step(page, 1000); // about 1.5 s after the throw: back at the player
    s = await poolState(page);
    expect(s.bounces!.active).toBe(0);
    expect(s.bounces!.hits).toBe(2);
    expect(s.enemyList[0]!.hp).toBe(72);
  });

  test('AC-3: the spear is still flying at 1.0 s and gone by 1.4 s (round trip 600 px at 500 px/s)', async ({
    page,
  }) => {
    await openSpearRun(page, [['spearBoomerang', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 100, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    await step(page, 900);
    expect((await poolState(page)).bounces!.active).toBe(1);
    await step(page, 500);
    expect((await poolState(page)).bounces!.active).toBe(0);
  });

  test('AC-3: the spear flies the full range, not stopping at the target: a walker at 250 px behind the target is also hit out and back (72), one at 340 px (past range + radii) is not', async ({
    page,
  }) => {
    await openSpearRun(page, [['spearBoomerang', 1]]);
    await spawnRooted(page, [
      { type: 'walker', x: 100, y: 0, hp: 100 },
      { type: 'walker', x: 250, y: 0, hp: 100 },
      { type: 'walker', x: 340, y: 0, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    await step(page, 1500);
    const s = await poolState(page);
    expect(s.enemyList.map((enemy) => enemy.hp)).toEqual([72, 72, 100]);
  });

  test('AC-3: an enemy is hit at most once per direction (2 hits in total over the round trip, never more)', async ({
    page,
  }) => {
    await openSpearRun(page, [['spearBoomerang', 1]]);
    await spawnRooted(page, [{ type: 'brute', x: 100, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    await step(page, 1800);
    const s = await poolState(page);
    expect(s.enemyList[0]!.hp).toBe(HUGE_HP - 28);
    expect(s.bounces!.hits).toBe(2);
  });

  test('AC-3: the spear flies toward the target position at throw time, a target off to the side gets hit too (nearest at 80 px straight down)', async ({
    page,
  }) => {
    await openSpearRun(page, [['spearBoomerang', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 0, y: 80, hp: 100 }]);
    await step(page, FRAME_MS);
    await step(page, 1500);
    expect((await poolState(page)).enemyList[0]!.hp).toBe(72);
  });

  test('AC-3: no enemy within range 300 (one at 320 px): no throw and the cooldown stays ready (it throws on the first frame one steps in range)', async ({
    page,
  }) => {
    await openSpearRun(page, [['spearBoomerang', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 320, y: 0, hp: HUGE_HP }]);
    await step(page, 3000);
    let s = await poolState(page);
    expect(s.bounces!.thrown).toBe(0);
    expect(s.bounces!.active).toBe(0);
    expect(s.enemyList[0]!.hp).toBe(HUGE_HP);
    await spawnRooted(page, [{ type: 'walker', x: 280, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    s = await poolState(page);
    expect(s.bounces!.thrown).toBe(1);
  });

  test('AC-3: the cooldown (2000 ms) starts at the throw, not when the spear is back', async ({
    page,
  }) => {
    await openSpearRun(page, [['spearBoomerang', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 100, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    expect((await poolState(page)).bounces!.thrown).toBe(1);
    await step(page, 1800); // spear is back (about 1.3 s) but the cooldown is not over
    expect((await poolState(page)).bounces!.thrown).toBe(1);
    await step(page, 300);
    expect((await poolState(page)).bounces!.thrown).toBe(2);
  });

  test('AC-3: L2 +5 damage (19): the round trip takes 38 from a walker', async ({ page }) => {
    await openSpearRun(page, [['spearBoomerang', 2]]);
    await spawnRooted(page, [{ type: 'walker', x: 100, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    await step(page, 1500);
    expect((await poolState(page)).enemyList[0]!.hp).toBe(62);
  });

  test('AC-3: L3 throws 2 spears (2 active during the flight, 0 after) and they hit in whole multiples of 19', async ({
    page,
  }) => {
    await openSpearRun(page, [['spearBoomerang', 3]]);
    expect((await skillOf(page, 'spearBoomerang')).count).toBe(2);
    await spawnRooted(page, [{ type: 'walker', x: 100, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    expect((await poolState(page)).bounces!.active).toBe(2);
    await step(page, 1500);
    const s = await poolState(page);
    expect(s.bounces!.active).toBe(0);
    const lost = HUGE_HP - s.enemyList[0]!.hp;
    expect(lost).toBeGreaterThan(0);
    expect(lost % 19).toBe(0);
  });

  test('AC-3: L5 throws 3 spears fanned 20 degrees apart: the middle one is on the target, the two side spears miss a walker 100 px away (2 hits of 24: 52 HP left)', async ({
    page,
  }) => {
    await openSpearRun(page, [['spearBoomerang', 5]]);
    await spawnRooted(page, [{ type: 'walker', x: 100, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    expect((await poolState(page)).bounces!.active).toBe(3);
    await step(page, 1700);
    const s = await poolState(page);
    expect(s.bounces!.active).toBe(0);
    expect(s.enemyList[0]!.hp).toBe(52);
  });

  test('AC-3: L4 range 360 and L5 3 spears with 24 damage (state values)', async ({ page }) => {
    await openSpearRun(page, [['spearBoomerang', 5]]);
    const skill = await skillOf(page, 'spearBoomerang');
    expect(skill.range).toBe(360);
    expect(skill.count).toBe(3);
    expect(skill.damage).toBe(24);
  });

  test("AC-3: Peco Peco Ride's spear range bonus applies: L5 gives range 390", async ({ page }) => {
    await openSpearRun(page, [
      ['spearBoomerang', 1],
      ['pecoPecoRide', 5],
    ]);
    expect((await skillOf(page, 'spearBoomerang')).range).toBeCloseTo(390, 3);
  });

  test('AC-3: spears are pooled: the boomerangs pool has 8 slots from run start and never grows', async ({
    page,
  }) => {
    await openSpearRun(page, [['spearBoomerang', 5]]);
    const before = (await poolState(page)).pools.find((pool) => pool.name === 'boomerangs');
    expect(before).toBeDefined();
    expect(before!.total).toBe(8);
    expect(before!.active).toBe(0);
    await spawnRooted(page, [{ type: 'walker', x: 100, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    const during = (await poolState(page)).pools.find((pool) => pool.name === 'boomerangs')!;
    expect(during.total).toBe(8);
    expect(during.active).toBe(3);
    await step(page, 3000);
    const after = (await poolState(page)).pools.find((pool) => pool.name === 'boomerangs')!;
    expect(after.total).toBe(8);
  });

  test('AC-3: a skill can pierce everything: a boss on the line takes the hit too (out and back)', async ({
    page,
  }) => {
    await openSpearRun(page, [['spearBoomerang', 1]]);
    await page.evaluate(() =>
      (
        window.__test as unknown as {
          spawn(t: string, c: number, a?: { x: number; y: number }, o?: { hp?: number }): number;
        }
      ).spawn('boss', 1, { x: 150, y: 0 }, { hp: 1000 }),
    );
    await page.evaluate(() =>
      (
        window.__test as unknown as {
          applyStatus(t: 'boss', s: string, o?: { durationMs: number }): number;
        }
      ).applyStatus('boss', 'stun', { durationMs: 20000 }),
    );
    await step(page, FRAME_MS);
    await step(page, 1500);
    const s = await poolState(page);
    expect(s.boss!.hp).toBe(972);
  });
});
