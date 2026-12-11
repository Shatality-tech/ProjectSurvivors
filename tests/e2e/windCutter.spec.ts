import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { step } from './helpers/runHooks';
import { openEvolved, spawnRootedAt } from './helpers/union';
import { FRAME_MS, distanceToPlayer, hpOf, skillOwned, windStormState } from './helpers/windStorm';

// Slice 19f AC-4 (docs/slices/19f-dragon-breath-wind-cutter-storm-blast.md): Wind Cutter.
// Setup: ?test=1&seed=1&class=knight, Bash off, spawning/pickup off, invincible; Bowling Bash and
// Two-Hand Quicken at Lv 5, then the evolution card. Walkers are rooted so separation and chasing
// do not move them (the nova's knockback still moves a rooted enemy).

const openCutter = (page: Page) =>
  openEvolved(page, { ids: ['bowlingBash', 'twoHandQuicken'], picks: ['windCutter'] });

/** Walkers at 60, 110 and 140 px on different sides (no overlap). Index 0, 1, 2. */
const RING = [
  { type: 'walker', x: 60, y: 0, hp: 1000 },
  { type: 'walker', x: 0, y: 110, hp: 1000 },
  { type: 'walker', x: -140, y: 0, hp: 1000 },
];

test.describe('AC-4: Wind Cutter', () => {
  test('AC-4: takes Bowling Bash slot; 28 damage per hit', async ({ page }) => {
    await openCutter(page);
    const state = await windStormState(page);
    const ids = state.skills.map((skill) => skill.id);
    expect(ids).toContain('windCutter');
    expect(ids).not.toContain('bowlingBash');
    expect(skillOwned(state, 'windCutter').damage).toBeCloseTo(28, 6);
  });

  test('AC-4: one cast deals 2 x damage to the walkers at 60 and 110 px (two hits each) and nothing at 140 px', async ({
    page,
  }) => {
    await openCutter(page);
    const hitsBefore = (await windStormState(page)).nova?.hits ?? 0;
    await spawnRootedAt(page, RING);
    await step(page, FRAME_MS);
    const state = await windStormState(page);
    const damage = skillOwned(state, 'windCutter').damage;
    expect(1000 - hpOf(state, 0)).toBeCloseTo(2 * damage, 6);
    expect(1000 - hpOf(state, 1)).toBeCloseTo(2 * damage, 6);
    expect(hpOf(state, 2)).toBe(1000);
    // Two hits for each of the two enemies, counted as separate hits.
    expect(state.nova!.hits - hitsBefore).toBe(4);
  });

  test('AC-4: both hit walkers end up farther from the player (pushed outward); the third does not move', async ({
    page,
  }) => {
    await openCutter(page);
    await spawnRootedAt(page, RING);
    const before = await windStormState(page);
    await step(page, FRAME_MS);
    await step(page, 300);
    const after = await windStormState(page);
    expect(distanceToPlayer(after, 0)).toBeGreaterThan(distanceToPlayer(before, 0) + 40);
    expect(distanceToPlayer(after, 1)).toBeGreaterThan(distanceToPlayer(before, 1) + 40);
    expect(distanceToPlayer(after, 2)).toBeCloseTo(distanceToPlayer(before, 2), 0);
  });

  test('AC-4: a walker with 20 HP takes one hit and dies (no second hit counted)', async ({
    page,
  }) => {
    await openCutter(page);
    const hitsBefore = (await windStormState(page)).nova?.hits ?? 0;
    await spawnRootedAt(page, [{ type: 'walker', x: 60, y: 0, hp: 20 }]);
    await step(page, FRAME_MS);
    const state = await windStormState(page);
    expect(state.enemyList.filter((enemy) => enemy.hp > 0)).toHaveLength(0);
    expect(state.nova!.hits - hitsBefore).toBe(1);
  });

  test('AC-4: with 20 HP and one 1000 HP neighbour, hits count 1 + 2 = 3', async ({ page }) => {
    await openCutter(page);
    const hitsBefore = (await windStormState(page)).nova?.hits ?? 0;
    await spawnRootedAt(page, [
      { type: 'walker', x: 60, y: 0, hp: 20 },
      { type: 'walker', x: 0, y: 90, hp: 1000 },
    ]);
    await step(page, FRAME_MS);
    expect((await windStormState(page)).nova!.hits - hitsBefore).toBe(3);
  });

  test('AC-4: no cast without an enemy in 120 px; the next cast follows after the cooldown shown in state()', async ({
    page,
  }) => {
    await openCutter(page);
    await spawnRootedAt(page, [{ type: 'walker', x: 300, y: 0, hp: 1000 }]);
    await step(page, 3000);
    const idle = await windStormState(page);
    expect(idle.nova?.hits ?? 0).toBe(0);

    await spawnRootedAt(page, [{ type: 'walker', x: 0, y: 80, hp: 100000 }]);
    await step(page, FRAME_MS);
    const first = (await windStormState(page)).nova!.hits;
    expect(first).toBe(2);
    // The cooldown from state() (Two-Hand Quicken may shorten the 1400 ms base).
    const cooldownMs = skillOwned(await windStormState(page), 'windCutter').cooldownMs;
    expect(cooldownMs).toBeLessThanOrEqual(1400);
    await step(page, cooldownMs - 200);
    // The first walker was pushed out of the 120 px radius; a fresh one waits for the cooldown.
    await spawnRootedAt(page, [{ type: 'walker', x: 60, y: 0, hp: 100000 }]);
    await step(page, 100);
    expect((await windStormState(page)).nova!.hits).toBe(2);
    await step(page, 200);
    expect((await windStormState(page)).nova!.hits).toBe(4);
  });
});
