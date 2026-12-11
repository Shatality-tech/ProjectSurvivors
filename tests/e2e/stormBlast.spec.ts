import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { grantXp, pickUpgrade, setUpgradePool, step } from './helpers/runHooks';
import { takeUpgradeTimes } from './helpers/loadout';
import { openEvolved, spawnRootedAt } from './helpers/union';
import {
  FRAME_MS,
  hpOf,
  skillOwned,
  strikeOf,
  windStormState,
  type WindStormState,
} from './helpers/windStorm';

// Slice 19f AC-5 (docs/slices/19f-dragon-breath-wind-cutter-storm-blast.md): Storm Blast.
// Setup: ?test=1&seed=1&class=knight, Bash off, spawning/pickup off, invincible; Bowling Bash and
// Sword Mastery at Lv 5, then the evolution card. Walkers are rooted (a knockback still moves a
// rooted enemy). The blast damage is 0.6 x the cast's hit damage, read from state().skills.

const PUSH_DONE_MS = 400; // the push lasts ~150 ms

const openStorm = (page: Page) =>
  openEvolved(page, { ids: ['bowlingBash', 'swordMastery'], picks: ['stormBlast'] });

const blastDamage = (state: WindStormState): number => 0.6 * skillOwned(state, 'stormBlast').damage;

test.describe('AC-5: Storm Blast', () => {
  test('AC-5: takes Bowling Bash slot (40 base damage, reach 100)', async ({ page }) => {
    await openStorm(page);
    const state = await windStormState(page);
    const ids = state.skills.map((skill) => skill.id);
    expect(ids).toContain('stormBlast');
    expect(ids).not.toContain('bowlingBash');
    expect(skillOwned(state, 'stormBlast').range).toBe(100);
  });

  test('AC-5: with 4 walkers within 100 px only the 3 nearest are launched (launched = 3)', async ({
    page,
  }) => {
    await openStorm(page);
    expect(strikeOf(await windStormState(page)).launched).toBe(0);
    await spawnRootedAt(page, [
      { type: 'walker', x: 40, y: 0, hp: 1000 },
      { type: 'walker', x: 0, y: 50, hp: 1000 },
      { type: 'walker', x: -60, y: 0, hp: 1000 },
      { type: 'walker', x: 0, y: -90, hp: 1000 },
    ]);
    await step(page, FRAME_MS);
    const strike = strikeOf(await windStormState(page));
    expect(strike.fired).toBe(1);
    expect(strike.launched).toBe(3);
  });

  test('AC-5: the target flies about 200 px away from the player', async ({ page }) => {
    await openStorm(page);
    await spawnRootedAt(page, [{ type: 'walker', x: 40, y: 0, hp: 1000 }]);
    await step(page, FRAME_MS);
    await step(page, PUSH_DONE_MS);
    const target = (await windStormState(page)).enemyList[0]!;
    expect(Math.abs(target.x - 240)).toBeLessThan(25);
  });

  test('AC-5: a bystander 50 px beyond the landing point takes 0.6 x damage and is pushed away once the push ends; one 120 px away takes nothing', async ({
    page,
  }) => {
    await openStorm(page);
    await spawnRootedAt(page, [
      { type: 'walker', x: 40, y: 0, hp: 1000 }, // the target, lands near (240, 0)
      { type: 'walker', x: 290, y: 0, hp: 1000 }, // 50 px beyond the landing point
      { type: 'walker', x: 360, y: 0, hp: 1000 }, // 120 px beyond it
    ]);
    await step(page, FRAME_MS);
    // The push has not ended on the cast frame: no landing blast yet.
    const early = await windStormState(page);
    expect(strikeOf(early).landingBlasts).toBe(0);
    expect(hpOf(early, 1)).toBe(1000);

    await step(page, PUSH_DONE_MS);
    const state = await windStormState(page);
    expect(1000 - hpOf(state, 1)).toBeCloseTo(blastDamage(state), 6);
    expect(hpOf(state, 2)).toBe(1000);
    expect(state.enemyList[1]!.x).toBeGreaterThan(290 + 20);
    const strike = strikeOf(state);
    expect(strike.landingBlasts).toBe(1);
    expect(strike.landingBlastHits).toBe(1);
  });

  test('AC-5: the launched target does not take its own blast (only the cast hit)', async ({
    page,
  }) => {
    await openStorm(page);
    await spawnRootedAt(page, [{ type: 'walker', x: 40, y: 0, hp: 1000 }]);
    await step(page, FRAME_MS);
    const afterCast = hpOf(await windStormState(page), 0);
    await step(page, PUSH_DONE_MS);
    const state = await windStormState(page);
    expect(hpOf(state, 0)).toBe(afterCast);
    expect(strikeOf(state).landingBlasts).toBe(1);
    expect(strikeOf(state).landingBlastHits).toBe(0);
  });

  test('AC-5: a 30 HP target killed by the cast hit blasts at once where it stood', async ({
    page,
  }) => {
    await openStorm(page);
    await spawnRootedAt(page, [
      { type: 'walker', x: 80, y: 0, hp: 30 },
      { type: 'walker', x: 110, y: 60, hp: 1000 }, // 67 px from the target, out of the 100 px reach
    ]);
    const before = strikeOf(await windStormState(page)).landingBlasts;
    await step(page, FRAME_MS);
    const state = await windStormState(page);
    // The killed target leaves enemyList: find the bystander by position (it is not launched).
    const bystander = state.enemyList.find((enemy) => enemy.y > 40)!;
    expect(1000 - bystander.hp).toBeCloseTo(blastDamage(state), 6);
    const strike = strikeOf(state);
    expect(strike.landingBlasts - before).toBe(1);
    expect(strike.landingBlastHits).toBe(1);
  });

  test('AC-5: a mint burst shows while a blast plays and is gone afterwards', async ({ page }) => {
    await openStorm(page);
    await spawnRootedAt(page, [{ type: 'walker', x: 40, y: 0, hp: 100000 }]);
    for (
      let frame = 0;
      frame < 60 && strikeOf(await windStormState(page)).landingBlasts === 0;
      frame++
    ) {
      await step(page, FRAME_MS);
    }
    expect(strikeOf(await windStormState(page)).landingBurstsVisible).toBeGreaterThanOrEqual(1);
    await step(page, 600);
    expect(strikeOf(await windStormState(page)).landingBurstsVisible).toBe(0);
  });

  test('AC-5: one blast per launched target: 3 targets give 3 landing blasts', async ({ page }) => {
    await openStorm(page);
    await spawnRootedAt(page, [
      { type: 'walker', x: 40, y: 0, hp: 100000 },
      { type: 'walker', x: 0, y: 50, hp: 100000 },
      { type: 'walker', x: -60, y: 0, hp: 100000 },
    ]);
    await step(page, FRAME_MS);
    await step(page, PUSH_DONE_MS);
    const strike = strikeOf(await windStormState(page));
    expect(strike.launched).toBe(3);
    expect(strike.landingBlasts).toBe(3);
  });

  test('AC-5 (review): another strike evolving while Storm Blast targets are in flight does not drop the landing blasts', async ({
    page,
  }) => {
    await openStorm(page); // Bash is off (owned at Lv 1), Storm Blast taken with Sword Mastery Lv 5
    await takeUpgradeTimes(page, 'bash', 4); // Bash Lv 5 + Sword Mastery Lv 5: Sonic Wave is ready
    await setUpgradePool(page, null);
    await step(page, 100);
    await spawnRootedAt(page, [
      { type: 'walker', x: 40, y: 0, hp: 1000 },
      { type: 'walker', x: 290, y: 0, hp: 1000 },
    ]);
    await step(page, FRAME_MS); // the Storm Blast cast; the target is in flight
    const flying = await windStormState(page);
    expect(strikeOf(flying).launched).toBe(1);
    expect(strikeOf(flying).landingBlasts).toBe(0);

    // Level up on the very next frame: the run pauses while the target is still in flight.
    const progress = await page.evaluate(
      () => window.__test!.state() as unknown as { xp: number; xpToNext: number },
    );
    await grantXp(page, progress.xpToNext - progress.xp);
    await step(page, FRAME_MS);
    const open = await windStormState(page);
    expect(open.levelUp).not.toBeNull();
    expect(strikeOf(open).landingBlasts).toBe(0);
    expect(open.levelUp!.evolution).toBe('sonicWave');
    await pickUpgrade(page, 3); // the strike evolution calls the strike kind's hideEffects
    await step(page, FRAME_MS);

    await step(page, PUSH_DONE_MS);
    const state = await windStormState(page);
    expect(strikeOf(state).landingBlasts).toBe(1);
    expect(strikeOf(state).landingBlastHits).toBe(1);
    const bystander = state.enemyList.find((enemy) => enemy.x > 250)!;
    expect(1000 - bystander.hp).toBeGreaterThan(0);
  });
});
