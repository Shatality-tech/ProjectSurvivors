import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { step } from './helpers/runHooks';
import { openEvolved, spawnRootedAt } from './helpers/union';
import { FRAME_MS, HUGE_HP, hpOf, skillOwned, windStormState } from './helpers/windStorm';

// Slice 19f AC-3 (docs/slices/19f-dragon-breath-wind-cutter-storm-blast.md): Dragon Breath.
// Setup: ?test=1&seed=1&class=knight, Bash off, spawning/pickup off, invincible; Brandish Spear and
// Peco Peco Ride at Lv 5, then the evolution card. Walkers are rooted (no push is the point).

const COOLDOWN_MS = 4000;

const openBreath = (page: Page) =>
  openEvolved(page, { ids: ['brandishSpear', 'pecoPecoRide'], picks: ['dragonBreath'] });

/** Current Dragon Breath range from state(): Peco Peco Ride (+30 % spear range) stays owned. */
const rangeOf = async (page: Page): Promise<number> =>
  skillOwned(await windStormState(page), 'dragonBreath').range;

/** 3 walkers 120 px left (30 px apart), 1 walker 100 px right, 1 walker `range + 20` px left. Index 0-2 left, 3 right, 4 far. */
const groupFor = (range: number) => [
  { type: 'walker', x: -120, y: -30, hp: 1000 },
  { type: 'walker', x: -120, y: 0, hp: 1000 },
  { type: 'walker', x: -120, y: 30, hp: 1000 },
  { type: 'walker', x: 100, y: 0, hp: 1000 },
  { type: 'walker', x: -(range + 20), y: 0, hp: 1000 },
];

test.describe('AC-3: Dragon Breath', () => {
  test('AC-3: takes Brandish Spear slot with 70 damage and a range above 180 (Peco Peco Ride)', async ({
    page,
  }) => {
    await openBreath(page);
    const state = await windStormState(page);
    const ids = state.skills.map((skill) => skill.id);
    expect(ids).toContain('dragonBreath');
    expect(ids).not.toContain('brandishSpear');
    expect(skillOwned(state, 'dragonBreath').range).toBeGreaterThanOrEqual(180);
    expect(skillOwned(state, 'dragonBreath').damage).toBeCloseTo(70, 6);
  });

  test('AC-3: one cast hits the 3 on the left for 70 each, not the right one, and not the one beyond the range', async ({
    page,
  }) => {
    await openBreath(page);
    await spawnRootedAt(page, groupFor(await rangeOf(page)));
    await step(page, FRAME_MS);
    const state = await windStormState(page);
    const damage = skillOwned(state, 'dragonBreath').damage;
    for (const index of [0, 1, 2])
      expect(1000 - hpOf(state, index), `left ${index}`).toBeCloseTo(damage, 6);
    expect(hpOf(state, 3)).toBe(1000);
    expect(hpOf(state, 4)).toBe(1000);
    expect(state.cones!.fired).toBe(1);
  });

  test('AC-3: the aim points at the densest group (left, about 180 degrees), not along the move direction', async ({
    page,
  }) => {
    await openBreath(page);
    expect((await windStormState(page)).cones!.lastAimDeg).toBeNull();
    await spawnRootedAt(page, groupFor(await rangeOf(page)));
    await step(page, FRAME_MS);
    const aim = (await windStormState(page)).cones!.lastAimDeg!;
    expect(Math.abs(Math.abs(aim) - 180)).toBeLessThan(5);
  });

  test('AC-3: every hit walker gets burn; the walkers not hit do not', async ({ page }) => {
    await openBreath(page);
    await spawnRootedAt(page, groupFor(await rangeOf(page)));
    await step(page, FRAME_MS);
    const { statuses } = await windStormState(page);
    for (const index of [0, 1, 2]) expect(statuses.list[index], `left ${index}`).toContain('burn');
    expect(statuses.list[3]).not.toContain('burn');
    expect(statuses.list[4]).not.toContain('burn');
  });

  test('AC-3: no push: the hit walkers stay where they were', async ({ page }) => {
    await openBreath(page);
    await spawnRootedAt(page, groupFor(await rangeOf(page)));
    await step(page, FRAME_MS);
    await step(page, 300);
    const { enemyList } = await windStormState(page);
    for (const index of [0, 1, 2]) {
      expect(Math.abs(enemyList[index]!.x - -120), `x ${index}`).toBeLessThan(3);
    }
  });

  test('AC-3: the burn ticks hurt afterwards (more than the breath alone)', async ({ page }) => {
    await openBreath(page);
    await spawnRootedAt(page, [{ type: 'walker', x: -100, y: 0, hp: 1000 }]);
    await step(page, FRAME_MS);
    const afterBreath = hpOf(await windStormState(page), 0);
    await step(page, 1200);
    expect(hpOf(await windStormState(page), 0)).toBeLessThan(afterBreath - 1e-6);
  });

  test('AC-3: with no enemy within range it does not cast (range from state) and the cooldown stays ready; it fires on the first frame one steps in', async ({
    page,
  }) => {
    await openBreath(page);
    await spawnRootedAt(page, [
      { type: 'walker', x: (await rangeOf(page)) + 70, y: 0, hp: HUGE_HP },
    ]);
    await step(page, 5000);
    expect((await windStormState(page)).cones!.fired).toBe(0);
    await spawnRootedAt(page, [{ type: 'walker', x: 100, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    expect((await windStormState(page)).cones!.fired).toBe(1);
  });

  test('AC-3: the next cast follows 4000 ms after the first (not before)', async ({ page }) => {
    await openBreath(page);
    await spawnRootedAt(page, [{ type: 'walker', x: -100, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    expect((await windStormState(page)).cones!.fired).toBe(1);
    await step(page, COOLDOWN_MS - 200);
    expect((await windStormState(page)).cones!.fired).toBe(1);
    await step(page, 300);
    expect((await windStormState(page)).cones!.fired).toBe(2);
  });

  test('AC-3: a walker on the burn-less side (right, 100 px) alone gets the breath: the lone enemy is the aim', async ({
    page,
  }) => {
    await openBreath(page);
    await spawnRootedAt(page, [{ type: 'walker', x: 100, y: 0, hp: 1000 }]);
    await step(page, FRAME_MS);
    const state = await windStormState(page);
    expect(1000 - hpOf(state, 0)).toBeGreaterThan(0);
    expect(Math.abs(state.cones!.lastAimDeg!)).toBeLessThan(5);
  });
});
