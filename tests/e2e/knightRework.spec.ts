import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { setSkills, setUpgradePool, step } from './helpers/runHooks';
import { setSkillOn, takeUpgrade } from './helpers/loadout';
import { ENEMIES } from '../../src/data/enemies';
import { KNIGHT } from '../../src/data/player';
import { openClass, read, rootAll, spawnWithHp } from './helpers/bash';
import { openSpearRun, spawnRooted } from './helpers/spear';
import { moveFor, poolState } from './helpers/knightPool';
import {
  FRAME_MS,
  HUGE_HP,
  openEvolved,
  openKnight,
  spawnRootedAt,
  stepUntilState,
  unionState,
  type UnionState,
} from './helpers/union';

// Slice 42 (docs/slices/42-knight-combat-rework.md) AC-1..AC-5: Knight DEF, Bash reach 110,
// Provoke and Frenzy taunt pull, Brandish Spear densest aim. Common setup:
// ?test=1&seed=1&class=knight, spawning off, pickup off. Walkers that must not move on their own
// are rooted: a knockback push still moves a rooted enemy (statusMotion: pushed beats held), so
// the pull can be measured without the walkers chasing the player.

const WALKER_CONTACT = 8;
const KNIGHT_DEF = 0.75;
const PUSH_DONE_MS = 400; // the push lasts 150 ms (STATUS_TUNING.knockbackPushMs)
const PULL_TOLERANCE = 4;
const BOSS_PULL_PX = 15; // 60 px, a boss takes a quarter

/** Distance from the player (read from the same state) to enemyList entry `index`. */
function distanceFromPlayer(state: UnionState, index: number): number {
  const player = state.player!;
  const enemy = state.enemyList[index]!;
  return Math.hypot(enemy.x - player.x, enemy.y - player.y);
}

/** The boss position and the player position from state(). */
async function bossDistance(page: Page): Promise<number> {
  return page.evaluate(() => {
    const s = window.__test!.state() as unknown as {
      boss: { x: number; y: number } | null;
      player: { x: number; y: number };
    };
    return Math.hypot(s.boss!.x - s.player.x, s.boss!.y - s.player.y);
  });
}

/** Knight with Provoke L1 (Bash off), pool restored, nothing spawned yet. */
async function openProvoke(page: Page): Promise<void> {
  await openKnight(page);
  await setSkillOn(page, false, 'bash');
  await takeUpgrade(page, 'provoke');
  await setUpgradePool(page, null);
  await step(page, 100);
}

/** Steps frame by frame until the enemy at `index` is marked vulnerable (the pulse reached it). */
const untilMarked = (page: Page, index: number): Promise<UnionState> =>
  stepUntilState(page, (state) => state.statuses.list[index]?.includes('vulnerable') === true, 400);

test.describe('AC-1: Knight DEF', () => {
  /** A mortal Knight at full HP with Bash off, a walker (contact 8) on top of it. */
  async function knightTouchedByWalker(page: Page, beforeTouch?: () => Promise<void>) {
    await openKnight(page, { mortal: true });
    await setSkillOn(page, false, 'bash');
    if (beforeTouch !== undefined) await beforeTouch();
    const before = (await unionState(page)).player!;
    await spawnRootedAt(page, [{ type: 'walker', x: 0, y: 0 }]);
    const hit = await stepUntilState(page, (state) => state.player!.hp < before.hp - 1e-6, 120);
    return { before, hit };
  }

  test('AC-1: a Knight at full HP touched by a walker (contact 8) loses 6', async ({ page }) => {
    const { before, hit } = await knightTouchedByWalker(page);
    expect(before.hp).toBe(before.maxHp);
    expect(before.hp - hit.player!.hp).toBeCloseTo(WALKER_CONTACT * KNIGHT_DEF, 6);
    expect(before.hp - hit.player!.hp).toBeCloseTo(6, 6);
  });

  test('AC-1: with Endure active the Knight loses 3 (8 x 0.75 x 0.5)', async ({ page }) => {
    const { before, hit } = await knightTouchedByWalker(page, async () => {
      await takeUpgrade(page, 'endure');
      await setUpgradePool(page, null);
      await step(page, 100);
    });
    // The first contact hit starts Endure and is already cut by it.
    expect(before.hp - hit.player!.hp).toBeCloseTo(WALKER_CONTACT * KNIGHT_DEF * 0.5, 6);
    expect(hit.buffs!.find((buff) => buff.skill === 'endure')!.active).toBe(true);
  });

  test('AC-1: a Wizard touched by the same walker loses 8', async ({ page }) => {
    await openClass(page, 'wizard', false);
    await setSkills(page, false);
    const before = (await read(page)).player!.hp;
    await spawnWithHp(page, 'walker', 1, { x: 0, y: 0 }, HUGE_HP);
    await rootAll(page);
    let hp = before;
    for (let frame = 0; frame < 120 && hp >= before - 1e-6; frame++) {
      await step(page, FRAME_MS);
      hp = (await read(page)).player!.hp;
    }
    expect(before - hp).toBeCloseTo(WALKER_CONTACT, 6);
  });

  test('AC-1: the DEF cut applies to every later hit too (second hit after the 500 ms window is 6 again)', async ({
    page,
  }) => {
    const { hit } = await knightTouchedByWalker(page);
    const hpAfterFirst = hit.player!.hp;
    const second = await stepUntilState(
      page,
      (state) => state.player!.hp < hpAfterFirst - 1e-6,
      120,
    );
    expect(hpAfterFirst - second.player!.hp).toBeCloseTo(6, 6);
  });
});

test.describe('AC-2: Bash reach', () => {
  test('AC-2: a walker 100 px away takes Bash 20 within 1100 ms', async ({ page }) => {
    await openClass(page);
    await spawnWithHp(page, 'walker', 1, { x: 100, y: 0 }, 1000);
    await rootAll(page);
    await step(page, 1100);
    const s = await read(page);
    expect(s.strikes!.fired).toBeGreaterThanOrEqual(1);
    expect(s.enemyList[0]!.hp).toBeLessThanOrEqual(980 + 1e-6);
    expect(s.enemyList[0]!.hp).toBeGreaterThan(900);
  });

  test('AC-2: the first hit on a walker 100 px away is exactly 20 damage', async ({ page }) => {
    await openClass(page);
    await spawnWithHp(page, 'walker', 1, { x: 100, y: 0 }, 1000);
    await rootAll(page);
    await step(page, FRAME_MS);
    const s = await read(page);
    expect(s.strikes!.fired).toBe(1);
    expect(s.enemyList[0]!.hp).toBeCloseTo(980, 6);
    expect(s.feel!.lastDamageText).toBe('20');
  });

  test('AC-2: a walker 125 px away takes nothing for 3000 ms and Bash stays ready', async ({
    page,
  }) => {
    await openClass(page);
    await spawnWithHp(page, 'walker', 1, { x: 125, y: 0 }, 1000);
    await rootAll(page);
    await step(page, 3000);
    let s = await read(page);
    expect(s.strikes!.fired).toBe(0);
    expect(s.enemyList[0]!.hp).toBeCloseTo(1000, 6);
    // Ready: a second walker stepping into reach is struck on the very next frame.
    await spawnWithHp(page, 'walker', 1, { x: 100, y: 0 }, 1000);
    await rootAll(page);
    await step(page, FRAME_MS);
    s = await read(page);
    expect(s.strikes!.fired).toBe(1);
  });

  test('AC-2: the reach edge is inclusive: a walker at exactly 110 px is hit, one at 112 px is not', async ({
    page,
  }) => {
    await openClass(page);
    await spawnWithHp(page, 'walker', 1, { x: 110, y: 0 }, 1000);
    await rootAll(page);
    await step(page, FRAME_MS);
    expect((await read(page)).enemyList[0]!.hp).toBeCloseTo(980, 6);

    await openClass(page);
    await spawnWithHp(page, 'walker', 1, { x: 112, y: 0 }, 1000);
    await rootAll(page);
    await step(page, 1100);
    const s = await read(page);
    expect(s.strikes!.fired).toBe(0);
    expect(s.enemyList[0]!.hp).toBeCloseTo(1000, 6);
  });

  test('AC-2: state().skills shows Bash reach 110', async ({ page }) => {
    await openClass(page);
    expect((await read(page)).skills.find((skill) => skill.id === 'bash')!.range).toBe(110);
  });
});

test.describe('AC-3: Provoke pull', () => {
  test('AC-3: a walker at 140 px ends 80 +- 4 px from the player, the one at 30 px is not moved, both are vulnerable', async ({
    page,
  }) => {
    await openProvoke(page);
    await spawnRootedAt(page, [
      { type: 'walker', x: 140, y: 0 },
      { type: 'walker', x: 0, y: 30 },
    ]);
    const start = await unionState(page);
    expect(distanceFromPlayer(start, 0)).toBeCloseTo(140, 0);
    await untilMarked(page, 0);
    await step(page, PUSH_DONE_MS);
    const s = await unionState(page);
    expect(Math.abs(distanceFromPlayer(s, 0) - 80)).toBeLessThanOrEqual(PULL_TOLERANCE);
    expect(Math.abs(distanceFromPlayer(s, 1) - 30)).toBeLessThanOrEqual(1);
    expect(s.statuses.list[0]).toContain('vulnerable');
    expect(s.statuses.list[1]).toContain('vulnerable');
  });

  test('AC-3: the pull points at the player: a walker diagonally at 140 px keeps its bearing', async ({
    page,
  }) => {
    await openProvoke(page);
    const d = 140 * Math.SQRT1_2;
    await spawnRootedAt(page, [{ type: 'walker', x: -d, y: d }]);
    await untilMarked(page, 0);
    await step(page, PUSH_DONE_MS);
    const s = await unionState(page);
    const enemy = s.enemyList[0]!;
    const player = s.player!;
    expect(Math.abs(distanceFromPlayer(s, 0) - 80)).toBeLessThanOrEqual(PULL_TOLERANCE);
    // Same side of the player as before (up-left of nothing: x negative, y positive).
    expect(enemy.x - player.x).toBeLessThan(0);
    expect(enemy.y - player.y).toBeGreaterThan(0);
    expect(Math.abs(Math.abs(enemy.x - player.x) - (enemy.y - player.y))).toBeLessThan(
      PULL_TOLERANCE * 2,
    );
  });

  test('AC-3: a walker at 90 px is pulled only 50 px (stops 40 px from the player)', async ({
    page,
  }) => {
    await openProvoke(page);
    await spawnRootedAt(page, [{ type: 'walker', x: 90, y: 0 }]);
    await untilMarked(page, 0);
    await step(page, PUSH_DONE_MS);
    expect(Math.abs(distanceFromPlayer(await unionState(page), 0) - 40)).toBeLessThanOrEqual(
      PULL_TOLERANCE,
    );
  });

  test('AC-3: a walker at exactly 40 px is not moved', async ({ page }) => {
    await openProvoke(page);
    await spawnRootedAt(page, [{ type: 'walker', x: 40, y: 0 }]);
    await untilMarked(page, 0);
    await step(page, PUSH_DONE_MS);
    expect(Math.abs(distanceFromPlayer(await unionState(page), 0) - 40)).toBeLessThanOrEqual(1);
  });

  test('AC-3: a boss at 140 px moves 15 px (a quarter of the pull)', async ({ page }) => {
    await openProvoke(page);
    expect(await spawnWithHp(page, 'boss', 1, { x: 140, y: 0 }, HUGE_HP)).toBe(1);
    await page.evaluate(() =>
      (
        window.__test as unknown as {
          applyStatus(t: 'boss', s: string, o?: { durationMs: number }): number;
        }
      ).applyStatus('boss', 'stun', { durationMs: 20000 }),
    );
    const before = await bossDistance(page);
    expect(before).toBeCloseTo(140, 0);
    await stepUntilState(page, (state) => state.statuses.boss.includes('vulnerable'), 400);
    await step(page, PUSH_DONE_MS);
    const after = await bossDistance(page);
    expect(Math.abs(before - after - BOSS_PULL_PX)).toBeLessThanOrEqual(PULL_TOLERANCE);
  });

  test('AC-3: a taunt pull does not cancel a push in progress (Magnum Break pushes a walker out, Provoke does not pull it back)', async ({
    page,
  }) => {
    await openKnight(page);
    await setSkillOn(page, false, 'bash');
    // Magnum Break first: it comes earlier in the nova slot order and fires on the same frame.
    await takeUpgrade(page, 'magnumBreak');
    await takeUpgrade(page, 'provoke');
    await setUpgradePool(page, null);
    await step(page, 100);
    await spawnRootedAt(page, [{ type: 'walker', x: 80, y: 0 }]);
    await untilMarked(page, 0);
    await step(page, PUSH_DONE_MS);
    const s = await unionState(page);
    // Pushed out by Magnum Break's 40 px knockback (80 -> 120); a pull would have left it near 80.
    expect(distanceFromPlayer(s, 0)).toBeGreaterThan(100);
  });

  test('AC-3: a stunned boss at 70 px is never pulled closer than player radius + boss radius after several pulses', async ({
    page,
  }) => {
    const minGap = KNIGHT.radius + ENEMIES.boss.radius;
    await openProvoke(page);
    expect(await spawnWithHp(page, 'boss', 1, { x: 70, y: 0 }, HUGE_HP)).toBe(1);
    for (let pulse = 0; pulse < 3; pulse++) {
      // Stun lasts 10000 ms on a boss; re-apply before each 6000 ms Provoke cycle.
      await page.evaluate(() =>
        (
          window.__test as unknown as {
            applyStatus(t: 'boss', s: string, o?: { durationMs: number }): number;
          }
        ).applyStatus('boss', 'stun', { durationMs: 20000 }),
      );
      await step(page, 6100);
      await step(page, PUSH_DONE_MS);
      expect(await bossDistance(page), `after cycle ${pulse}`).toBeGreaterThanOrEqual(minGap - 1);
    }
  });

  test('AC-3: an enemy outside the Provoke radius (200 px, L1 radius 150) is neither marked nor pulled', async ({
    page,
  }) => {
    await openProvoke(page);
    await spawnRootedAt(page, [
      { type: 'walker', x: 140, y: 0 },
      { type: 'walker', x: 0, y: -240 },
    ]);
    await untilMarked(page, 0);
    await step(page, PUSH_DONE_MS);
    const s = await unionState(page);
    expect(s.statuses.list[1]).not.toContain('vulnerable');
    expect(Math.abs(distanceFromPlayer(s, 1) - 240)).toBeLessThanOrEqual(1);
  });
});

test.describe('AC-4: Frenzy pulls', () => {
  /** Knight with Frenzy (union of Provoke and Endure, both Lv 5); Bash off. */
  const openFrenzy = (page: Page) =>
    openEvolved(page, { ids: ['provoke', 'endure'], picks: ['frenzy'] });

  test('AC-4: a rooted walker at 140 px ends 80 +- 4 px from the player after a Frenzy pulse', async ({
    page,
  }) => {
    await openFrenzy(page);
    await spawnRootedAt(page, [{ type: 'walker', x: 140, y: 0 }]);
    await untilMarked(page, 0);
    await step(page, PUSH_DONE_MS);
    const s = await unionState(page);
    expect(Math.abs(distanceFromPlayer(s, 0) - 80)).toBeLessThanOrEqual(PULL_TOLERANCE);
    expect(s.statuses.list[0]).toContain('vulnerable');
  });

  test('AC-4: later pulses keep pulling but never closer than 40 px', async ({ page }) => {
    await openFrenzy(page);
    await spawnRootedAt(page, [{ type: 'walker', x: 140, y: 0 }]);
    await untilMarked(page, 0);
    await step(page, PUSH_DONE_MS);
    // Two more pulses (every 2000 ms): 80 -> 40, then it stays at 40.
    await step(page, 2100);
    await step(page, PUSH_DONE_MS);
    let s = await unionState(page);
    expect(Math.abs(distanceFromPlayer(s, 0) - 40)).toBeLessThanOrEqual(PULL_TOLERANCE);
    await step(page, 2000);
    await step(page, PUSH_DONE_MS);
    s = await unionState(page);
    expect(Math.abs(distanceFromPlayer(s, 0) - 40)).toBeLessThanOrEqual(PULL_TOLERANCE);
  });
});

test.describe('AC-5: Brandish Spear densest aim', () => {
  test('AC-5: the player moving right, 3 walkers 80 px left and 1 at 80 px right: the 3 are hit, the right one is not', async ({
    page,
  }) => {
    await openSpearRun(page, [['brandishSpear', 1]]);
    await moveFor(page, 1, 0, 200);
    const player = (await poolState(page)).player!;
    await spawnRooted(page, [
      { type: 'walker', x: player.x - 80, y: player.y - 12, hp: 100 },
      { type: 'walker', x: player.x - 80, y: player.y, hp: 100 },
      { type: 'walker', x: player.x - 80, y: player.y + 12, hp: 100 },
      { type: 'walker', x: player.x + 80, y: player.y, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    const s = await poolState(page);
    expect(s.cones!.fired).toBe(1);
    expect(s.enemyList.map((enemy) => enemy.hp)).toEqual([82, 82, 82, 100]);
  });

  test('AC-5: with no enemy within range it does not fire and the cooldown stays ready', async ({
    page,
  }) => {
    await openSpearRun(page, [['brandishSpear', 1]]);
    await moveFor(page, 1, 0, 200);
    const player = (await poolState(page)).player!;
    // Range 110 + walker radius 14 = 124: 160 px is out, whichever way the player moves.
    await spawnRooted(page, [
      { type: 'walker', x: player.x + 160, y: player.y, hp: HUGE_HP },
      { type: 'walker', x: player.x - 160, y: player.y, hp: HUGE_HP },
    ]);
    await step(page, 3000);
    let s = await poolState(page);
    expect(s.cones!.fired).toBe(0);
    expect(s.enemyList.map((enemy) => enemy.hp)).toEqual([HUGE_HP, HUGE_HP]);
    // Ready: a walker behind the player (the move direction is right) is hit on the next frame.
    await spawnRooted(page, [{ type: 'walker', x: player.x - 60, y: player.y, hp: 100 }]);
    await step(page, FRAME_MS);
    s = await poolState(page);
    expect(s.cones!.fired).toBe(1);
    expect(s.enemyList[2]!.hp).toBe(82);
  });

  test('AC-5: the aim ignores the move direction: a lone walker behind the moving player is hit', async ({
    page,
  }) => {
    await openSpearRun(page, [['brandishSpear', 1]]);
    await moveFor(page, 1, 0, 200);
    const player = (await poolState(page)).player!;
    await spawnRooted(page, [{ type: 'walker', x: player.x - 80, y: player.y, hp: 100 }]);
    await step(page, FRAME_MS);
    expect((await poolState(page)).enemyList[0]!.hp).toBe(82);
  });
});
