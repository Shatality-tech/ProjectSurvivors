import { expect, test } from '@playwright/test';
import { step } from './helpers/runHooks';
import { openSpearRun, spawnRooted } from './helpers/spear';
import { FRAME_MS, HUGE_HP, moveFor, poolState, skillOf } from './helpers/knightPool';

// Slice 19c AC-2 (Brandish Spear, kind `cone`) and the AC-6 cone-look counter. Common setup:
// ?test=1&seed=1&class=knight, Bash off, spawning off, pickup off, invincible. Enemies are rooted
// and spawned relative to where the player stopped. Since slice 42 the cone aims at the densest
// group (`coneAim: 'densest'`), not along the last movement; the move direction is only kept in
// state().aim.

const PUSH_DONE_MS = 250;
const TOLERANCE = 3; // px; a push is exact, neighbours may separate a pixel or two

/** Offset of a walker `distance` px from the player at `degrees` counter-clockwise from the right (screen y is down). */
function polar(distance: number, degrees: number): { x: number; y: number } {
  const radians = (degrees * Math.PI) / 180;
  return { x: distance * Math.cos(radians), y: -distance * Math.sin(radians) };
}

test.describe('AC-2: Brandish Spear', () => {
  test('AC-2: L1 stats in state(): 18 damage, 1800 ms, range 110, angle 120, 1 cast', async ({
    page,
  }) => {
    await openSpearRun(page, [['brandishSpear', 1]]);
    const skill = await skillOf(page, 'brandishSpear');
    expect(skill.level).toBe(1);
    expect(skill.damage).toBe(18);
    expect(skill.cooldownMs).toBe(1800);
    expect(skill.range).toBe(110);
    expect(skill.area).toBe(120);
  });

  test('AC-2: the aim starts to the right (1, 0) and is a unit vector', async ({ page }) => {
    await openSpearRun(page, [['brandishSpear', 1]]);
    const aim = (await poolState(page)).aim!;
    expect(aim.x).toBeCloseTo(1, 6);
    expect(aim.y).toBeCloseTo(0, 6);
  });

  test('AC-2: after moving right and stopping, the cone aims at the densest group (slice 42): walkers at 80 px at 0, 50 and 70 degrees take 18 and are pushed 40 px outward; 80 px left and 160 px right take nothing', async ({
    page,
  }) => {
    await openSpearRun(page, [['brandishSpear', 1]]);
    await moveFor(page, 1, 0, 200);
    const player = (await poolState(page)).player!;
    const offsets = [
      { x: 80, y: 0 },
      polar(80, 50),
      polar(80, 70),
      { x: -80, y: 0 },
      { x: 160, y: 0 },
    ];
    await spawnRooted(
      page,
      offsets.map((offset) => ({
        type: 'walker',
        x: player.x + offset.x,
        y: player.y + offset.y,
        hp: 100,
      })),
    );
    await step(page, FRAME_MS);
    await step(page, PUSH_DONE_MS);
    const s = await poolState(page);
    expect(s.cones!.fired).toBe(1);
    // The 120 degree cone aimed at the 50 degree walker holds the 0, 50 and 70 degree ones (3), the
    // one aimed at 0 degrees would hold only 2.
    expect(s.cones!.hits).toBe(3);
    expect(s.enemyList.map((enemy) => enemy.hp)).toEqual([82, 82, 82, 100, 100]);
    // Pushed 40 px along the line from the player through the enemy.
    for (const [index, degrees] of [
      [0, 0],
      [1, 50],
      [2, 70],
    ] as const) {
      const hit = s.enemyList[index]!;
      const wanted = polar(120, degrees);
      expect(Math.abs(hit.x - player.x - wanted.x), `hit ${index} x`).toBeLessThan(TOLERANCE);
      expect(Math.abs(hit.y - player.y - wanted.y), `hit ${index} y`).toBeLessThan(TOLERANCE);
    }
    for (const index of [3, 4]) {
      const untouched = s.enemyList[index]!;
      const start = offsets[index]!;
      expect(Math.abs(untouched.x - player.x - start.x)).toBeLessThan(TOLERANCE);
      expect(Math.abs(untouched.y - player.y - start.y)).toBeLessThan(TOLERANCE);
    }
  });

  test('AC-2: after moving up the cone still goes to the denser group (slice 42): two walkers 80 px right are hit, the one 80 px above is not', async ({
    page,
  }) => {
    await openSpearRun(page, [['brandishSpear', 1]]);
    await moveFor(page, 0, -1, 200);
    const player = (await poolState(page)).player!;
    const aim = (await poolState(page)).aim!;
    expect(aim.x).toBeCloseTo(0, 6);
    expect(aim.y).toBeCloseTo(-1, 6);
    await spawnRooted(page, [
      { type: 'walker', x: player.x, y: player.y - 80, hp: 100 },
      { type: 'walker', x: player.x + 80, y: player.y - 15, hp: 100 },
      { type: 'walker', x: player.x + 80, y: player.y + 15, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    const s = await poolState(page);
    expect(s.enemyList.map((enemy) => enemy.hp)).toEqual([100, 82, 82]);
  });

  test('AC-2: the aim keeps the last movement direction while standing still and follows a new one (left)', async ({
    page,
  }) => {
    await openSpearRun(page, [['brandishSpear', 1]]);
    await moveFor(page, -1, 0, 100);
    await step(page, 500);
    const aim = (await poolState(page)).aim!;
    expect(aim.x).toBeCloseTo(-1, 6);
    expect(aim.y).toBeCloseTo(0, 6);
  });

  test('AC-2: a diagonal move (down-right) gives a normalized aim (0.7071, 0.7071), not (1, 1)', async ({
    page,
  }) => {
    await openSpearRun(page, [['brandishSpear', 1]]);
    await moveFor(page, 1, 1, 100);
    const aim = (await poolState(page)).aim!;
    expect(aim.x).toBeCloseTo(Math.SQRT1_2, 3);
    expect(aim.y).toBeCloseTo(Math.SQRT1_2, 3);
    expect(Math.hypot(aim.x, aim.y)).toBeCloseTo(1, 3);
  });

  test('AC-2: after a diagonal move (down-right) the cone goes to the denser group, up-left (slice 42): two walkers 80 px up-left are hit, the one 80 px down-right is not', async ({
    page,
  }) => {
    await openSpearRun(page, [['brandishSpear', 1]]);
    await moveFor(page, 1, 1, 100);
    const player = (await poolState(page)).player!;
    const d = 80 * Math.SQRT1_2;
    await spawnRooted(page, [
      { type: 'walker', x: player.x + d, y: player.y + d, hp: 100 },
      { type: 'walker', x: player.x - d - 10, y: player.y - d, hp: 100 },
      { type: 'walker', x: player.x - d, y: player.y - d - 10, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    expect((await poolState(page)).enemyList.map((enemy) => enemy.hp)).toEqual([100, 82, 82]);
  });

  test('AC-2: an enemy centred on the player counts', async ({ page }) => {
    await openSpearRun(page, [['brandishSpear', 1]]);
    const player = (await poolState(page)).player!;
    await spawnRooted(page, [{ type: 'walker', x: player.x, y: player.y, hp: 100 }]);
    await step(page, FRAME_MS);
    const s = await poolState(page);
    expect(s.cones!.fired).toBe(1);
    expect(s.enemyList[0]!.hp).toBe(82);
  });

  test('AC-2: range is centre distance <= 110 + 14: a walker at 126 px is out', async ({
    page,
  }) => {
    await openSpearRun(page, [['brandishSpear', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 126, y: 0, hp: HUGE_HP }]);
    await step(page, 200);
    expect((await poolState(page)).cones!.fired).toBe(0);
  });

  test('AC-2: range is centre distance <= 110 + 14: a walker at 123 px is hit', async ({
    page,
  }) => {
    await openSpearRun(page, [['brandishSpear', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 123, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    const s = await poolState(page);
    expect(s.cones!.fired).toBe(1);
    expect(s.enemyList[0]!.hp).toBe(82);
  });

  test('AC-2: no enemy within range: no cast and the cooldown stays ready (it fires on the first frame one steps in, even behind the player)', async ({
    page,
  }) => {
    await openSpearRun(page, [['brandishSpear', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 200, y: 0, hp: HUGE_HP }]); // beyond 110 + 14
    await step(page, 3000);
    let s = await poolState(page);
    expect(s.cones!.fired).toBe(0);
    expect(s.enemyList[0]!.hp).toBe(HUGE_HP);
    // Behind the player is fine now: the aim is the densest group, not the move direction.
    await spawnRooted(page, [{ type: 'walker', x: -60, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    s = await poolState(page);
    expect(s.cones!.fired).toBe(1);
    expect(s.enemyList[1]!.hp).toBe(HUGE_HP - 18);
  });

  test('AC-2: the cooldown is 1800 ms from the cast', async ({ page }) => {
    await openSpearRun(page, [['brandishSpear', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 20, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    expect((await poolState(page)).cones!.fired).toBe(1);
    await step(page, 1700);
    expect((await poolState(page)).cones!.fired).toBe(1);
    await step(page, 300);
    expect((await poolState(page)).cones!.fired).toBe(2);
  });

  test('AC-2: L2 adds 20 px range: a walker at 140 px is out at L1 but hit at L2 (range 130 + 14)', async ({
    page,
  }) => {
    await openSpearRun(page, [['brandishSpear', 2]]);
    expect((await skillOf(page, 'brandishSpear')).range).toBe(130);
    await spawnRooted(page, [{ type: 'walker', x: 140, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    expect((await poolState(page)).cones!.fired).toBe(1);
  });

  test('AC-2: L3 +6 damage (24), L4 cooldown 1440, L5 damage 30 and range 150 in state()', async ({
    page,
  }) => {
    await openSpearRun(page, [['brandishSpear', 5]]);
    const skill = await skillOf(page, 'brandishSpear');
    expect(skill.damage).toBe(30);
    expect(skill.range).toBe(150);
    expect(skill.cooldownMs).toBeCloseTo(1440, 3);
  });

  test("AC-2: Peco Peco Ride's spear range bonus applies: L5 (+30 %) gives range 143 and reaches a walker at 150 px", async ({
    page,
  }) => {
    await openSpearRun(page, [
      ['brandishSpear', 1],
      ['pecoPecoRide', 5],
    ]);
    expect((await skillOf(page, 'brandishSpear')).range).toBeCloseTo(143, 3);
    await spawnRooted(page, [{ type: 'walker', x: 150, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    expect((await poolState(page)).cones!.fired).toBe(1);
  });

  test('AC-2: Spear Mastery (+8 % spear damage per level) applies to the cone: L5 gives 18 x 1.4 = 25.2', async ({
    page,
  }) => {
    await openSpearRun(page, [
      ['brandishSpear', 1],
      ['spearMastery', 5],
    ]);
    expect((await skillOf(page, 'brandishSpear')).damage).toBeCloseTo(25.2, 3);
  });
});

test.describe('AC-6: Brandish Spear look counter', () => {
  test('AC-6: one cone look shows on the cast and none remain 300 ms later (gone by 250 ms)', async ({
    page,
  }) => {
    await openSpearRun(page, [['brandishSpear', 1]]);
    expect((await poolState(page)).cones!.looksVisible).toBe(0);
    await spawnRooted(page, [{ type: 'walker', x: 20, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    expect((await poolState(page)).cones!.looksVisible).toBe(1);
    await step(page, 300);
    expect((await poolState(page)).cones!.looksVisible).toBe(0);
  });
});
