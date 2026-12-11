import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { setSkills, step } from './helpers/runHooks';
import {
  bringBashToLevel,
  openClass,
  read,
  recordFrames,
  rootAll,
  spawnWithHp,
  type Slice16State,
} from './helpers/bash';

// Slice 16 AC-4 (Bash strikes) and AC-5 (Bash levels and Fatal Blow).
// Common setup: ?test=1&seed=1&class=knight, spawning off, pickup off, invincible, player idle at
// (0, 0). One step(17) is one frame (16.67 ms). Enemies that must not move are rooted first:
// Arcade separation pushes free enemies apart before skills act.

const FRAME_MS = 17;
const HUGE_HP = 100000;

const hpOfAll = async (page: Page): Promise<number[]> =>
  (await read(page)).enemyList.map((enemy) => enemy.hp);

test.describe('AC-4: Bash strikes', () => {
  test('AC-4: the first frame kills a walker at (60, 0) and shows one 20 damage number', async ({
    page,
  }) => {
    await openClass(page);
    await spawnWithHp(page, 'walker', 1, { x: 60, y: 0 });
    await step(page, FRAME_MS);
    const s = await read(page);
    expect(s.kills).toBe(1);
    expect(s.enemies!.active).toBe(0);
    expect(s.feel!.damageNumbers).toBe(1);
    expect(s.feel!.lastDamageText).toBe('20');
    expect(s.strikes!.fired).toBe(1);
    // Below level 5 nothing rolls.
    expect(s.strikes!.rolls).toBe(0);
  });

  test('AC-4: a brute at (60, 0) and a walker at (100, 0) both take 20 from one strike', async ({
    page,
  }) => {
    await openClass(page);
    await spawnWithHp(page, 'brute', 1, { x: 60, y: 0 }, 1000);
    await spawnWithHp(page, 'walker', 1, { x: 100, y: 0 }, 1000);
    await rootAll(page);
    await step(page, FRAME_MS);
    const s = await read(page);
    expect(s.strikes!.fired).toBe(1);
    expect(s.enemyList).toHaveLength(2);
    // 40 px between the centres <= 30 splash + 14 walker radius.
    expect(s.enemyList.find((e) => e.type === 'brute')!.hp).toBeCloseTo(980, 6);
    expect(s.enemyList.find((e) => e.type === 'walker')!.hp).toBeCloseTo(980, 6);
    expect(s.feel!.damageNumbers).toBe(2);
  });

  test('AC-4: a walker at (110, 0) is outside the splash (50 > 44) and is not hit', async ({
    page,
  }) => {
    await openClass(page);
    await spawnWithHp(page, 'brute', 1, { x: 60, y: 0 }, 1000);
    await spawnWithHp(page, 'walker', 1, { x: 110, y: 0 }, 1000);
    await rootAll(page);
    await step(page, FRAME_MS);
    const s = await read(page);
    expect(s.strikes!.fired).toBe(1);
    expect(s.enemyList.find((e) => e.type === 'brute')!.hp).toBeCloseTo(980, 6);
    expect(s.enemyList.find((e) => e.type === 'walker')!.hp).toBeCloseTo(1000, 6);
  });

  test('AC-4: a walker alone at (125, 0) is never hit (reach 110 is centre to centre)', async ({
    page,
  }) => {
    await openClass(page);
    await spawnWithHp(page, 'walker', 1, { x: 125, y: 0 }, 1000);
    await rootAll(page);
    await step(page, 3000);
    const s = await read(page);
    expect(s.strikes!.fired).toBe(0);
    expect(s.enemyList[0]!.hp).toBeCloseTo(1000, 6);
    expect(s.feel!.damageNumbers).toBe(0);
  });

  test('AC-4: strikes land 1000 ms apart against a brute parked at (50, 0)', async ({ page }) => {
    await openClass(page);
    await spawnWithHp(page, 'brute', 1, { x: 50, y: 0 }, HUGE_HP);
    await rootAll(page);

    const samples = await recordFrames(page, 3300);
    const strikeTimes: number[] = [];
    samples.forEach((sample, index) => {
      const before = index === 0 ? 0 : samples[index - 1]!.fired;
      if (sample.fired > before) strikeTimes.push(sample.t);
    });
    expect(strikeTimes).toHaveLength(4);
    for (let i = 1; i < strikeTimes.length; i++) {
      const gap = strikeTimes[i]! - strikeTimes[i - 1]!;
      expect(gap).toBeGreaterThanOrEqual(1000);
      expect(gap).toBeLessThan(1000 + FRAME_MS);
    }
    const hp = (await hpOfAll(page))[0]!;
    expect(hp).toBeCloseTo(HUGE_HP - 4 * 20, 6);
  });

  test('AC-4: with no enemy in reach for 3000 ms nothing fires, then a walker at (40, 0) is hit on the next frame', async ({
    page,
  }) => {
    await openClass(page);
    await step(page, 3000);
    expect((await read(page)).strikes!.fired).toBe(0);
    await spawnWithHp(page, 'walker', 1, { x: 40, y: 0 }, 1000);
    await rootAll(page);
    await step(page, FRAME_MS);
    const s = await read(page);
    expect(s.strikes!.fired).toBe(1);
    expect(s.enemyList[0]!.hp).toBeCloseTo(980, 6);
  });

  test('AC-4: the impact flash shows at the target for 150 ms of run clock, then hides', async ({
    page,
  }) => {
    await openClass(page);
    await spawnWithHp(page, 'brute', 1, { x: 60, y: 0 }, HUGE_HP);
    await rootAll(page);
    expect((await read(page)).strikes!.flashVisible).toBe(0);

    await step(page, FRAME_MS);
    let s = await read(page);
    expect(s.strikes!.fired).toBe(1);
    expect(s.strikes!.flashVisible).toBe(1);
    expect(s.strikes!.flashX).toBeCloseTo(60, 3);
    expect(s.strikes!.flashY).toBeCloseTo(0, 3);

    await step(page, 100);
    s = await read(page);
    expect(s.strikes!.flashVisible).toBe(1);

    await step(page, 100);
    s = await read(page);
    expect(s.strikes!.flashVisible).toBe(0);
    expect(s.strikes!.fired).toBe(1);
  });

  test('AC-4: the flash is frozen while paused and finishes after the resume', async ({ page }) => {
    await openClass(page);
    await spawnWithHp(page, 'brute', 1, { x: 60, y: 0 }, HUGE_HP);
    await rootAll(page);
    await step(page, FRAME_MS);
    expect((await read(page)).strikes!.flashVisible).toBe(1);

    await page.keyboard.press('Escape');
    await step(page, FRAME_MS);
    const paused = await read(page);
    expect(paused.overlay).toBe('pause');
    expect(paused.strikes!.flashVisible).toBe(1);

    await step(page, 500);
    const stillPaused = await read(page);
    expect(stillPaused.elapsedMs).toBe(paused.elapsedMs);
    expect(stillPaused.strikes!.flashVisible).toBe(1);
    expect(stillPaused.strikes!.fired).toBe(1);

    await page.keyboard.press('Escape');
    await step(page, 200);
    expect((await read(page)).strikes!.flashVisible).toBe(0);
  });

  test('AC-4: the strikeFlashes pool has 6 slots from run start and is never grown per strike', async ({
    page,
  }) => {
    await openClass(page);
    let pool = (await read(page)).pools.find((entry) => entry.name === 'strikeFlashes');
    expect(pool).toBeDefined();
    expect(pool!.total).toBe(6);
    expect(pool!.active).toBe(0);

    await spawnWithHp(page, 'brute', 1, { x: 60, y: 0 }, HUGE_HP);
    await rootAll(page);
    await step(page, 3200);
    const s = await read(page);
    expect(s.strikes!.fired).toBeGreaterThanOrEqual(3);
    pool = s.pools.find((entry) => entry.name === 'strikeFlashes');
    expect(pool!.total).toBe(6);
  });

  test('AC-4: before any strike state().strikes reads all zero with the flash hidden', async ({
    page,
  }) => {
    await openClass(page);
    const s = await read(page);
    expect(s.strikes).not.toBeNull();
    expect(s.strikes!.fired).toBe(0);
    expect(s.strikes!.rolls).toBe(0);
    expect(s.strikes!.flashVisible).toBe(0);
  });

  test('AC-4: the Wizard never fires a strike (Bash is not owned) and the pool still exists', async ({
    page,
  }) => {
    await openClass(page, 'wizard');
    await spawnWithHp(page, 'brute', 1, { x: 60, y: 0 }, HUGE_HP);
    await step(page, 2000);
    const s = await read(page);
    expect(s.strikes!.fired).toBe(0);
    expect(s.strikes!.rolls).toBe(0);
    expect(s.pools.find((entry) => entry.name === 'strikeFlashes')!.total).toBe(6);
  });

  test('AC-4: state().skills shows Bash with reach 110 and splash 30 at level 1', async ({
    page,
  }) => {
    await openClass(page);
    const s = await read(page);
    expect(s.skills.map((skill) => skill.id)).toEqual(['bash']);
    const bash = s.skills[0]!;
    expect(bash.level).toBe(1);
    expect(bash.damage).toBe(20);
    expect(bash.cooldownMs).toBeCloseTo(1000, 6);
    expect(bash.range).toBe(110);
    expect(bash.area).toBe(30);
  });

  test('AC-4: a walker killed by the splash counts as a kill through the normal path', async ({
    page,
  }) => {
    await openClass(page);
    await spawnWithHp(page, 'brute', 1, { x: 60, y: 0 }, HUGE_HP);
    await spawnWithHp(page, 'walker', 1, { x: 100, y: 0 });
    await rootAll(page);
    await step(page, FRAME_MS);
    const s = await read(page);
    expect(s.kills).toBe(1);
    expect(s.enemyList.map((enemy) => enemy.type)).toEqual(['brute']);
  });
});

/** Six rooted 100000 HP brutes, all inside reach and splash of the nearest one. */
async function parkSixBrutes(page: Page): Promise<void> {
  const spots = [
    { x: 30, y: 0 },
    { x: 50, y: 0 },
    { x: 50, y: 20 },
    { x: 50, y: -20 },
    { x: 40, y: 40 },
    { x: 40, y: -40 },
  ];
  for (const spot of spots) await spawnWithHp(page, 'brute', 1, spot, HUGE_HP);
  expect(await rootAll(page)).toBe(6);
}

interface FatalBlowRun {
  list: string[][];
  strikes: Slice16State['strikes'];
  hp: number[];
  partialFrames: number;
  stunnedFrames: number;
}

/** Bash L5, six brutes parked in reach, 10 s run clock frame by frame; returns what tests compare. */
async function runFatalBlowScenario(page: Page): Promise<FatalBlowRun> {
  await openClass(page);
  await bringBashToLevel(page, 5);
  await parkSixBrutes(page);
  let partialFrames = 0;
  let stunnedFrames = 0;
  let lastFired = 0;
  for (const sample of await recordFrames(page, 10000)) {
    if (sample.fired <= lastFired) continue;
    lastFired = sample.fired;
    const stunned = sample.stunned.filter(Boolean).length;
    // All six brutes were hit on this frame; one without stun failed its roll.
    if (stunned > 0) stunnedFrames++;
    if (stunned < 6) partialFrames++;
  }
  const end = await read(page);
  return {
    list: end.statuses.list,
    strikes: end.strikes,
    hp: end.enemyList.map((enemy) => enemy.hp),
    partialFrames,
    stunnedFrames,
  };
}

test.describe('AC-5: Bash levels and Fatal Blow', () => {
  test('AC-5: Bash L5 shows damage 34, cooldown 800, reach 110, splash 45 in state().skills', async ({
    page,
  }) => {
    await openClass(page);
    await bringBashToLevel(page, 5);
    const bash = (await read(page)).skills.find((skill) => skill.id === 'bash')!;
    expect(bash.level).toBe(5);
    expect(bash.damage).toBe(34);
    expect(bash.cooldownMs).toBeCloseTo(800, 6);
    expect(bash.range).toBe(110);
    expect(bash.area).toBe(45);
  });

  test('AC-5: at L5 every enemy hit rolls once, some brutes are stunned and some hits do not stun', async ({
    page,
  }) => {
    const run = await runFatalBlowScenario(page);
    expect(run.strikes!.fired).toBeGreaterThan(5);
    expect(run.strikes!.rolls).toBeGreaterThan(0);
    // Six enemies are hit by every strike and each hit rolls exactly once.
    expect(run.strikes!.rolls).toBe(run.strikes!.fired * 6);
    expect(run.stunnedFrames).toBeGreaterThan(0);
    expect(run.partialFrames).toBeGreaterThan(0);
    // 34 damage per hit on every brute, no hit skipped.
    for (const hp of run.hp) expect(hp).toBeCloseTo(HUGE_HP - run.strikes!.fired * 34, 6);
  });

  test('AC-5: two page loads give identical statuses.list, strikes and enemy HP', async ({
    page,
    context,
  }) => {
    const first = await runFatalBlowScenario(page);
    const secondPage = await context.newPage();
    const second = await runFatalBlowScenario(secondPage);
    expect(second).toEqual(first);
  });

  test('AC-5: on one rooted brute each stun ends 1000 ms after the strike frame that started it', async ({
    page,
  }) => {
    await openClass(page);
    await bringBashToLevel(page, 5);
    await spawnWithHp(page, 'brute', 1, { x: 50, y: 0 }, HUGE_HP);
    await rootAll(page);

    const frames = await recordFrames(page, 15000);
    const samples = frames.map((frame) => ({
      t: frame.t,
      fired: frame.fired,
      stunned: frame.stunned[0] === true,
    }));

    // Group consecutive stunned samples into episodes; strike frames inside an episode are the
    // frames where `fired` grew. The stun ends 1000 ms after the last strike that (re)applied it.
    let completeEpisodes = 0;
    let episodeStart = -1;
    for (let i = 0; i < samples.length; i++) {
      const sample = samples[i]!;
      if (sample.stunned && episodeStart < 0) episodeStart = i;
      if (!sample.stunned && episodeStart >= 0) {
        const strikeFrames: number[] = [];
        for (let j = episodeStart; j < i; j++) {
          const before = j === 0 ? 0 : samples[j - 1]!.fired;
          if (samples[j]!.fired > before) strikeFrames.push(samples[j]!.t);
        }
        expect(strikeFrames.length).toBeGreaterThan(0);
        const endsAfter = strikeFrames.map((t) => sample.t - t);
        const matches = endsAfter.some((ms) => ms >= 1000 && ms < 1000 + FRAME_MS);
        expect(matches, `stun episode ending at ${sample.t}: ${endsAfter.join(', ')}`).toBe(true);
        completeEpisodes++;
        episodeStart = -1;
      }
    }
    expect(completeEpisodes).toBeGreaterThan(0);
  });

  test('AC-5: below L5 nothing rolls (L4 run with hits: rolls 0, no stun)', async ({ page }) => {
    await openClass(page);
    await bringBashToLevel(page, 4);
    await parkSixBrutes(page);
    await step(page, 5000);
    const s = await read(page);
    expect(s.strikes!.fired).toBeGreaterThan(0);
    expect(s.strikes!.rolls).toBe(0);
    expect(s.statuses.counts.stun).toBe(0);
    expect(s.statuses.list.every((list) => !list.includes('stun'))).toBe(true);
  });

  test('AC-5: L4 splash is 45: a walker at 55 px from the target is hit at L4 but not at L1', async ({
    page,
  }) => {
    // Target brute at (60, 0), walker at (115, 0): 55 px > 30 + 14 = 44 (L1), <= 45 + 14 = 59 (L4).
    await openClass(page);
    await spawnWithHp(page, 'brute', 1, { x: 60, y: 0 }, HUGE_HP);
    await spawnWithHp(page, 'walker', 1, { x: 115, y: 0 }, 1000);
    await rootAll(page);
    await step(page, FRAME_MS);
    expect((await read(page)).enemyList.find((e) => e.type === 'walker')!.hp).toBeCloseTo(1000, 6);

    await openClass(page);
    await bringBashToLevel(page, 4);
    await spawnWithHp(page, 'brute', 1, { x: 60, y: 0 }, HUGE_HP);
    await spawnWithHp(page, 'walker', 1, { x: 115, y: 0 }, 1000);
    await rootAll(page);
    await step(page, FRAME_MS);
    expect((await read(page)).enemyList.find((e) => e.type === 'walker')!.hp).toBeCloseTo(974, 6);
  });
});

test.describe('AC-5: spawn hp option', () => {
  test('AC-5: spawn(type, n, undefined, { hp }) gives ring-spawned enemies that hp', async ({
    page,
  }) => {
    await openClass(page);
    await setSkills(page, false);
    const spawned = await page.evaluate(() =>
      (
        window.__test as unknown as {
          spawn(t: string, c: number, a?: { x: number; y: number }, o?: { hp?: number }): number;
        }
      ).spawn('brute', 3, undefined, { hp: 12345 }),
    );
    expect(spawned).toBe(3);
    await step(page, FRAME_MS);
    const list = (await read(page)).enemyList;
    expect(list).toHaveLength(3);
    for (const enemy of list) expect(enemy.hp).toBe(12345);
  });
});
