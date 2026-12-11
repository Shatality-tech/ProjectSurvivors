import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { grantXp, pickUpgrade, setUpgradePool, state, step } from './helpers/runHooks';
import { applyStatus } from './helpers/statuses';
import { setSkillOn, takeUpgrade, takeUpgradeTimes } from './helpers/loadout';
import {
  FRAME_MS,
  HUGE_HP,
  kit,
  kitSkill,
  novaOf,
  openKit,
  pauseWithEsc,
  resumeWithEsc,
  spawnTough,
  stepUntilKit,
  timedBonusOf,
  type TimedBonusState,
} from './helpers/knightKit';

// Slice 17 AC-2: Magnum Break as in RO (knockback, fire bonus, burn at L5, growing flame ring).
// Common setup: ?test=1&seed=1&class=knight, Bash off unless a case uses it, spawning off,
// pickup off, invincible, player idle at (0, 0). One step(17) is one frame (16.67 ms).

const RING_TEXTURE_RADIUS = 64;

/** Knight with Magnum Break L`level` taken (Bash off). */
async function openWithMagnumBreak(page: Page, level = 1): Promise<void> {
  await openKit(page);
  await takeUpgradeTimes(page, 'magnumBreak', level);
  await setUpgradePool(page, null);
}

test.describe('AC-2: knockback', () => {
  test('AC-2: the first frame deals 12 and pushes a brute at (60, 0) 40 px (+-1) away over 150 ms', async ({
    page,
  }) => {
    await openWithMagnumBreak(page);
    await spawnTough(page, 'brute', { x: 60, y: 0 });
    await step(page, FRAME_MS);
    let s = await kit(page);
    expect(s.enemyList[0]!.hp).toBeCloseTo(HUGE_HP - 12, 6);
    expect(s.feel!.lastDamageText).toBe('12');

    // 9 more frames = the 150 ms push.
    await step(page, 150);
    s = await kit(page);
    expect(Math.abs(s.enemyList[0]!.x - 100)).toBeLessThanOrEqual(1);
    expect(Math.abs(s.enemyList[0]!.y)).toBeLessThanOrEqual(1);
  });

  test('AC-2: the push goes away from the player in any direction (brute at (0, -60) ends near (0, -100))', async ({
    page,
  }) => {
    await openWithMagnumBreak(page);
    await spawnTough(page, 'brute', { x: 0, y: -60 });
    await step(page, FRAME_MS);
    await step(page, 150);
    const s = await kit(page);
    expect(Math.abs(s.enemyList[0]!.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(s.enemyList[0]!.y + 100)).toBeLessThanOrEqual(1);
  });

  test('AC-2: the boss at (60, 0) is pushed a quarter of the distance: 10 px (+-1)', async ({
    page,
  }) => {
    await openWithMagnumBreak(page);
    await spawnTough(page, 'boss', { x: 60, y: 0 });
    expect(await applyStatus(page, 'boss', 'stun')).toBe(1);
    await step(page, FRAME_MS);
    await step(page, 150);
    const s = await kit(page);
    expect(Math.abs(s.boss.x - 70)).toBeLessThanOrEqual(1);
  });

  test('AC-2: an enemy outside the radius is neither hurt nor pushed', async ({ page }) => {
    await openWithMagnumBreak(page);
    await spawnTough(page, 'brute', { x: 60, y: 0 });
    await spawnTough(page, 'walker', { x: -200, y: 0 });
    await step(page, FRAME_MS);
    await step(page, 150);
    const s = await kit(page);
    const far = s.enemyList.find((enemy) => enemy.type === 'walker')!;
    expect(far.hp).toBeCloseTo(HUGE_HP, 6);
    // It only walks toward the player at its own speed: it was not pushed away (x stays > -205).
    expect(far.x).toBeGreaterThan(-205);
  });
});

test.describe('AC-2: fire bonus', () => {
  test('AC-2: after the blast the timed bonus is active until blast + 1000 ms with the glow visible on that frame', async ({
    page,
  }) => {
    await openWithMagnumBreak(page);
    const before = await timedBonusOf(page, 'magnumBreak');
    expect(before.active).toBe(false);
    expect(before.glowVisible).toBe(false);

    await spawnTough(page, 'brute', { x: 60, y: 0 });
    await step(page, FRAME_MS);
    const s = await kit(page);
    const bonus = s.timedBonuses!.find((entry) => entry.skill === 'magnumBreak')!;
    expect(bonus.active).toBe(true);
    expect(bonus.glowVisible).toBe(true);
    expect(bonus.untilMs - s.elapsedMs).toBeCloseTo(1000, 3);
  });

  test('AC-2: Bash reads 24 during the window and shows a hit of 24; 1000 ms after the blast the bonus is off and Bash reads 20', async ({
    page,
  }) => {
    await openKit(page, { bashOn: true });
    await takeUpgrade(page, 'magnumBreak');
    await setUpgradePool(page, null);
    expect((await kitSkill(page, 'bash')).damage).toBeCloseTo(20, 6);

    // At (20, 0) the blast pushes the brute to (60, 0): still inside Bash's reach of 70.
    await spawnTough(page, 'brute', { x: 20, y: 0 });
    await step(page, FRAME_MS);
    let s = await kit(page);
    // Nova acts before strike in the frame, so Bash's first hit already has the bonus.
    expect(s.skills.find((skill) => skill.id === 'bash')!.damage).toBeCloseTo(24, 6);
    expect(s.feel!.lastDamageText).toBe('24');
    expect(s.enemyList[0]!.hp).toBeCloseTo(HUGE_HP - 12 - 24, 6);
    const until = s.timedBonuses![0]!.untilMs;

    // Still inside the window 15 frames later (250 ms).
    await step(page, 250);
    s = await kit(page);
    expect(s.skills.find((skill) => skill.id === 'bash')!.damage).toBeCloseTo(24, 6);
    expect(s.timedBonuses![0]!.active).toBe(true);

    // Past blast + 1000 ms (not on the boundary frame).
    s = await stepUntilKit(page, (state) => state.elapsedMs >= until + FRAME_MS, 120);
    expect(s.timedBonuses![0]!.active).toBe(false);
    expect(s.timedBonuses![0]!.glowVisible).toBe(false);
    expect(s.skills.find((skill) => skill.id === 'bash')!.damage).toBeCloseTo(20, 6);
  });

  test('AC-2: a Bash hit after the window shows 20 (the second Bash strike at 1000 ms is not boosted)', async ({
    page,
  }) => {
    await openKit(page, { bashOn: true });
    await takeUpgrade(page, 'magnumBreak');
    await setUpgradePool(page, null);
    await spawnTough(page, 'brute', { x: 20, y: 0 });
    await step(page, FRAME_MS);
    const first = await kit(page);
    const until = first.timedBonuses![0]!.untilMs;
    // The next strike lands about 1000 ms after the first, when the window has just closed.
    const second = await stepUntilKit(page, (state) => state.strikes!.fired >= 2, 120);
    expect(second.elapsedMs).toBeGreaterThanOrEqual(until - FRAME_MS);
    expect(second.feel!.lastDamageText).toBe('20');
  });

  test('AC-2: paused time does not use up the bonus', async ({ page }) => {
    await openWithMagnumBreak(page);
    await spawnTough(page, 'brute', { x: 60, y: 0 });
    await step(page, FRAME_MS);
    const blast = await timedBonusOf(page, 'magnumBreak');
    expect(blast.active).toBe(true);

    await pauseWithEsc(page);
    const pausedAt = (await kit(page)).elapsedMs;
    await step(page, 5000);
    const stillPaused = await kit(page);
    expect(stillPaused.elapsedMs).toBe(pausedAt);
    const bonus = stillPaused.timedBonuses![0]!;
    expect(bonus.active).toBe(true);
    expect(bonus.untilMs).toBe(blast.untilMs);

    await resumeWithEsc(page);
    const after = await kit(page);
    expect(after.timedBonuses![0]!.active).toBe(true);
  });

  test('AC-2: a level-up overlay pauses the bonus clock too', async ({ page }) => {
    await openWithMagnumBreak(page);
    await spawnTough(page, 'brute', { x: 60, y: 0 });
    await step(page, FRAME_MS);
    const blast = await timedBonusOf(page, 'magnumBreak');
    const progress = await state(page);
    await grantXp(page, progress.xpToNext - progress.xp);
    await step(page, FRAME_MS);
    expect((await kit(page)).overlay).toBe('levelUp');
    await step(page, 5000);
    const held = await timedBonusOf(page, 'magnumBreak');
    expect(held.active).toBe(true);
    expect(held.untilMs).toBe(blast.untilMs);
    await pickUpgrade(page, 0);
  });

  // Was Magnum Break L4 + Haste L5 (960 ms); the Knight has no Haste since 2026-12-01 (owner), so
  // the shorter cooldown comes from Magnum Break L4 alone (2000 x 0.8 = 1600 ms).
  test('AC-2: with Magnum Break L4 (cooldown 1600 ms) the bonus lasts 800 ms and is off before the next blast', async ({
    page,
  }) => {
    await openWithMagnumBreak(page, 4);
    expect((await kitSkill(page, 'magnumBreak')).cooldownMs).toBeCloseTo(1600, 3);

    await spawnTough(page, 'brute', { x: 60, y: 0 });
    const samples: { t: number; bonus: TimedBonusState }[] = [];
    for (let frame = 0; frame < 110; frame++) {
      await step(page, FRAME_MS);
      const s = await kit(page);
      samples.push({ t: s.elapsedMs, bonus: s.timedBonuses![0]! });
    }
    const firstActive = samples.find((sample) => sample.bonus.active)!;
    expect(firstActive.bonus.untilMs - firstActive.t).toBeCloseTo(800, 3);

    // The next blast shows up as a new untilMs. Between the two blasts the bonus was off.
    const secondIndex = samples.findIndex(
      (sample) => sample.bonus.untilMs > firstActive.bonus.untilMs,
    );
    expect(secondIndex).toBeGreaterThan(0);
    const between = samples.slice(0, secondIndex);
    expect(between.some((sample) => !sample.bonus.active && sample.t > firstActive.t)).toBe(true);
    const secondBlastTime = samples[secondIndex]!.t;
    expect(secondBlastTime - firstActive.t).toBeGreaterThanOrEqual(1600);
    expect(secondBlastTime - firstActive.t).toBeLessThan(1600 + 2 * FRAME_MS);
  });
});

test.describe('AC-2: burn at Lv 5', () => {
  test('AC-2: below L5 no burn; at L5 every enemy hit burns for 3000 ms, 2 per tick (6 ticks, 12 damage)', async ({
    page,
  }) => {
    await openWithMagnumBreak(page, 1);
    await spawnTough(page, 'brute', { x: 60, y: 0 });
    await step(page, FRAME_MS);
    expect((await kit(page)).statuses.list[0]).not.toContain('burn');

    await openWithMagnumBreak(page, 5);
    const skill = await kitSkill(page, 'magnumBreak');
    expect(skill.level).toBe(5);
    expect(skill.effectDurationMs).toBe(3000);
    expect(skill.effectStrength).toBeCloseTo(2, 9);

    await spawnTough(page, 'brute', { x: 60, y: 0 });
    await step(page, FRAME_MS);
    // Switch the skill off so nothing reapplies the burn.
    await setSkillOn(page, false, 'magnumBreak');
    let s = await kit(page);
    expect(s.statuses.list[0]).toContain('burn');
    const afterBlast = s.enemyList[0]!.hp;

    await step(page, 2900);
    s = await kit(page);
    expect(s.statuses.list[0]).toContain('burn');

    await step(page, 200);
    s = await kit(page);
    expect(s.statuses.list[0]).not.toContain('burn');
    expect(s.enemyList[0]!.hp).toBeCloseTo(afterBlast - 6 * 2, 6);
  });

  test('AC-2: Magnum Break reports effectDurationMs and effectStrength 0 below L5', async ({
    page,
  }) => {
    await openWithMagnumBreak(page, 4);
    const skill = await kitSkill(page, 'magnumBreak');
    expect(skill.level).toBe(4);
    expect(skill.effectDurationMs).toBe(0);
    expect(skill.effectStrength).toBe(0);
  });
});

test.describe('AC-2: flame ring', () => {
  test('AC-2: the ring grows from 0.3 of full scale at the blast through about 0.63 and 0.95 of it', async ({
    page,
  }) => {
    await openWithMagnumBreak(page);
    const full = (await kitSkill(page, 'magnumBreak')).range / RING_TEXTURE_RADIUS;
    expect(await novaOf(page, 'magnumBreak')).toMatchObject({ ringVisible: false });

    await spawnTough(page, 'brute', { x: 60, y: 0 });
    await step(page, FRAME_MS);
    let nova = await novaOf(page, 'magnumBreak');
    expect(nova.ringVisible).toBe(true);
    expect(nova.ringScale / full).toBeCloseTo(0.3, 1);

    await step(page, 117);
    nova = await novaOf(page, 'magnumBreak');
    expect(nova.ringVisible).toBe(true);
    expect(nova.ringScale / full).toBeCloseTo(0.63, 1);

    await step(page, 116);
    nova = await novaOf(page, 'magnumBreak');
    expect(nova.ringVisible).toBe(true);
    expect(nova.ringScale / full).toBeCloseTo(0.95, 1);

    await step(page, 50);
    expect((await novaOf(page, 'magnumBreak')).ringVisible).toBe(false);
  });

  test('AC-2: the ring never shrinks while it shows', async ({ page }) => {
    await openWithMagnumBreak(page);
    await spawnTough(page, 'brute', { x: 60, y: 0 });
    let previous = 0;
    for (let frame = 0; frame < 14; frame++) {
      await step(page, FRAME_MS);
      const nova = await novaOf(page, 'magnumBreak');
      if (!nova.ringVisible) continue;
      expect(nova.ringScale).toBeGreaterThanOrEqual(previous);
      previous = nova.ringScale;
    }
    expect(previous).toBeGreaterThan(0);
  });

  test('AC-2: Magnum Break has its own ring texture key', async ({ page }) => {
    await openWithMagnumBreak(page);
    const nova = await novaOf(page, 'magnumBreak');
    expect(nova.textureKey.length).toBeGreaterThan(0);
    expect(nova.textureKey).toContain('magnumBreak');
  });
});

test.describe('AC-2: no enemy, no blast', () => {
  test('AC-2: with nothing in range there is no blast, no bonus and the skill stays ready', async ({
    page,
  }) => {
    await openWithMagnumBreak(page);
    await step(page, 3000);
    const idle = await kit(page);
    expect(idle.timedBonuses![0]!.active).toBe(false);
    expect((await novaOf(page, 'magnumBreak')).ringVisible).toBe(false);
    await spawnTough(page, 'brute', { x: 60, y: 0 });
    await step(page, FRAME_MS);
    expect((await timedBonusOf(page, 'magnumBreak')).active).toBe(true);
  });
});

// The original case used Haste L5 to land the next blast inside the old bonus. The Knight has no
// Haste since 2026-12-01 (owner), so that timing can't be reached with Knight cards; the
// SkillLoadout unit test 'Regression (slice 17 review)' covers it with a cooldown modifier. Here:
// levelling Magnum Break while its own bonus is on must not give it the bonus.
test('Regression (slice 17 review): Magnum Break never boosts its own blast, even when levelled while its bonus is on', async ({
  page,
}) => {
  await openWithMagnumBreak(page, 3);
  await spawnTough(page, 'brute', { x: 60, y: 0 });
  await step(page, FRAME_MS);
  const firstBlast = await kit(page);
  // L3 damage 18, not boosted (the bonus starts with this blast).
  expect(firstBlast.enemyList[0]!.hp).toBeCloseTo(HUGE_HP - 18, 6);
  const firstUntil = firstBlast.timedBonuses![0]!.untilMs;
  expect(firstUntil - firstBlast.elapsedMs).toBeCloseTo(1000, 3);

  // Within the 1000 ms bonus: Magnum Break L4 (damage stays 18, cooldown 1600 ms).
  await takeUpgrade(page, 'magnumBreak');
  await setUpgradePool(page, null);
  const during = await kit(page);
  expect(during.elapsedMs).toBeLessThan(firstUntil);
  expect(during.timedBonuses![0]!.active).toBe(true);
  const skill = await kitSkill(page, 'magnumBreak');
  expect(skill.level).toBe(4);
  expect(skill.cooldownMs).toBeCloseTo(1600, 3);
  expect(skill.damage).toBeCloseTo(18, 6);

  let before = await kit(page);
  for (let frame = 0; frame < 130; frame++) {
    await step(page, FRAME_MS);
    const now = await kit(page);
    if (now.timedBonuses![0]!.untilMs !== firstUntil) {
      // The second blast hits for its plain 18.
      expect(before.enemyList[0]!.hp - now.enemyList[0]!.hp).toBeCloseTo(18, 6);
      return;
    }
    before = now;
  }
  throw new Error('the second blast never happened');
});
