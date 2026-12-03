import { expect, test } from '@playwright/test';
import { collectErrors, grantXp, pickUpgrade, step } from './helpers/runHooks';
import { levelUpOnce, openClass } from './helpers/bash';
import { setSkillOn } from './helpers/loadout';
import { FRAME_MS, HUGE_HP, openSpearRun, spawnRooted, spearState } from './helpers/spear';

// Slice 42b (docs/slices/42b-pierce-line-spear-stab-removed.md): Pierce as a line of fast thrusts,
// Spear Stab removed, Phantom Thrust from Pierce. The per-thrust numbers live in line.spec.ts and
// pierce.spec.ts; the evolution offers in knightEvolutions.spec.ts. Common setup:
// ?test=1&seed=1&class=knight, spawning off, pickup off, invincible, walkers rooted.

const SEQUENCE_DONE_MS = 150;
const LEVEL_UPS = 40;

test.describe('AC-1: Pierce thrusts (spec scenario)', () => {
  test('AC-1: three walkers at 60, 100 and 140 px and one at 60 px left: 7 each after the cast frame, 21 each 150 ms later, left one untouched, hits +9', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [
      { type: 'walker', x: 60, y: 0, hp: 100 },
      { type: 'walker', x: 100, y: 0, hp: 100 },
      { type: 'walker', x: 140, y: 0, hp: 100 },
      { type: 'walker', x: -60, y: 0, hp: 100 },
    ]);
    const hitsBefore = (await spearState(page)).lines!.hits;
    await step(page, FRAME_MS);
    expect((await spearState(page)).enemyList.map((enemy) => enemy.hp)).toEqual([93, 93, 93, 100]);
    await step(page, SEQUENCE_DONE_MS);
    const s = await spearState(page);
    expect(s.enemyList.map((enemy) => enemy.hp)).toEqual([79, 79, 79, 100]);
    expect(s.lines!.hits - hitsBefore).toBe(9);
  });

  test('AC-1: the thrusts land 60 ms apart on the run clock: 7 at the cast frame, still 7 at +40 ms, 14 by +80 ms, 21 by +140 ms', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 60, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    const hpAfter = async (): Promise<number> => (await spearState(page)).enemyList[0]!.hp;
    expect(await hpAfter()).toBe(93);
    await step(page, 34); // two frames: 34 ms after the cast frame, thrust 2 (60 ms) not yet due
    expect(await hpAfter()).toBe(93);
    await step(page, 51); // 85 ms after the cast frame: thrust 2 landed, thrust 3 (120 ms) not yet
    expect(await hpAfter()).toBe(86);
    await step(page, 51); // 136 ms: thrust 3 landed
    expect(await hpAfter()).toBe(79);
  });
});

test.describe('AC-2: length and readiness', () => {
  test('AC-2: L1 a walker at 175 px takes nothing in 1300 ms and Pierce stays ready; at 150 px it takes 21', async ({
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

  test('AC-2: the cooldown starts on the cast frame (1200 ms), not after the last thrust: the second cast is not before 1200 ms and happens by 1250 ms', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [{ type: 'walker', x: 60, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    await step(page, 1150);
    expect((await spearState(page)).lines!.fired).toBe(1);
    await step(page, 100);
    expect((await spearState(page)).lines!.fired).toBe(2);
  });
});

test.describe('AC-3: Pierce L5', () => {
  test('AC-3: one walker (HP 100) at 100 px took 40 (4 x 10) 200 ms after the cast, and the stats read count 4, damage 10, range 200, cooldown 960', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 5]]);
    const skill = (await spearState(page)).skills.find((entry) => entry.id === 'pierce')!;
    expect(skill.count).toBe(4);
    expect(skill.damage).toBe(10);
    expect(skill.range).toBe(200);
    expect(skill.cooldownMs).toBeCloseTo(960, 6);
    await spawnRooted(page, [{ type: 'walker', x: 100, y: 0, hp: 100 }]);
    await step(page, FRAME_MS);
    await step(page, 200);
    expect((await spearState(page)).enemyList[0]!.hp).toBe(60);
  });
});

test.describe('AC-4: Spear Stab gone', () => {
  test('AC-4: 40 level-up rolls with seed 1 never offer Spear Stab', async ({ page }) => {
    await openClass(page, 'knight');
    const offered: string[] = [];
    for (let i = 0; i < LEVEL_UPS; i++) offered.push(...(await levelUpOnce(page, 0)));
    expect(offered.length).toBeGreaterThan(0);
    expect(offered).not.toContain('spearStab');
  });
});

test.describe('AC-5: Phantom Thrust and pending thrusts', () => {
  test('AC-5: an evolution picked during Pierce pending thrusts deals no further Pierce hits and nothing errors', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await openSpearRun(page, [
      ['pierce', 5],
      ['pecoPecoRide', 5],
    ]);
    await spawnRooted(page, [{ type: 'walker', x: 60, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS); // the cast frame: thrust 1 of 4 landed, 3 pending
    const progress = (await page.evaluate(() => window.__test!.state())) as unknown as {
      xp: number;
      xpToNext: number;
    };
    await grantXp(page, progress.xpToNext - progress.xp);
    await step(page, FRAME_MS);
    const open = await spearState(page);
    expect(open.levelUp!.evolution).toBe('phantomThrust');
    const hitsOpen = open.lines!.hits;
    const hpOpen = open.enemyList[0]!.hp;
    expect(hitsOpen).toBeGreaterThanOrEqual(1);
    expect(hitsOpen).toBeLessThan(4); // a sequence was still pending
    await pickUpgrade(page, 3);
    // Phantom Thrust is off so any damage after the pick could only come from stale Pierce thrusts.
    await setSkillOn(page, false, 'phantomThrust');
    await step(page, 400);
    const after = await spearState(page);
    expect(after.skills.map((skill) => skill.id)).toContain('phantomThrust');
    expect(after.skills.map((skill) => skill.id)).not.toContain('pierce');
    expect(after.lines!.hits).toBe(hitsOpen);
    expect(after.enemyList[0]!.hp).toBe(hpOpen);
    expect(errors).toEqual([]);
  });

  test('AC-5: after the evolution Phantom Thrust fires on its own (3 thrusts of 14 on a walker in reach: 42)', async ({
    page,
  }) => {
    await openSpearRun(page, [
      ['pierce', 5],
      ['pecoPecoRide', 5],
    ]);
    const progress = (await page.evaluate(() => window.__test!.state())) as unknown as {
      xp: number;
      xpToNext: number;
    };
    await grantXp(page, progress.xpToNext - progress.xp);
    await step(page, 100);
    expect((await spearState(page)).levelUp!.evolution).toBe('phantomThrust');
    await pickUpgrade(page, 3);
    await step(page, FRAME_MS);
    await spawnRooted(page, [{ type: 'walker', x: 150, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    await step(page, SEQUENCE_DONE_MS);
    const s = await spearState(page);
    expect(s.lines!.fired).toBe(1);
    expect(HUGE_HP - s.enemyList[0]!.hp).toBeCloseTo(42, 6);
  });
});
