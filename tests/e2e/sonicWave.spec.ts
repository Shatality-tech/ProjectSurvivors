import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { grantXp, pickUpgrade, setUpgradePool, step } from './helpers/runHooks';
import { openClass } from './helpers/bash';
import { setSkillOn, takeUpgrade, takeUpgradeTimes } from './helpers/loadout';
import {
  FRAME_MS,
  HUGE_HP,
  skillState,
  spawnRooted,
  spearState,
  type SpearState,
} from './helpers/spear';

// Slice 19b AC-5: Sonic Wave, the first skill evolution (Bash L5 + Sword Mastery L5), and the AC-6
// look counter for it. Setup: ?test=1&seed=1&class=knight, spawning off, pickup off, invincible.
// Bash sits in loadout slot 0 and Pierce (a line skill since slice 42b) in slot 1.

/** Opens the Knight with Bash L5 (off while levelling), Sword Mastery L5 and Pierce L1; overlay closed. */
async function openReadyKnight(page: Page): Promise<void> {
  await openClass(page, 'knight');
  await setSkillOn(page, false, 'bash');
  await takeUpgrade(page, 'pierce');
  await takeUpgradeTimes(page, 'bash', 4);
  await takeUpgradeTimes(page, 'swordMastery', 5);
  await setUpgradePool(page, null);
  await step(page, 100);
  const s = await spearState(page);
  expect(s.overlay).toBeNull();
  expect(s.skills.map((skill) => skill.id)).toEqual(['bash', 'pierce']);
  expect(s.skills[0]!.level).toBe(5);
  expect(s.passives!.swordMastery).toBe(5);
}

/** Gains the next level and steps once so the overlay opens; returns the open state. */
async function openNextLevelUp(page: Page): Promise<SpearState> {
  const progress = await page.evaluate(
    () => window.__test!.state() as unknown as { xp: number; xpToNext: number },
  );
  await grantXp(page, progress.xpToNext - progress.xp);
  await step(page, 100);
  const s = await spearState(page);
  expect(s.levelUp, 'level-up open').not.toBeNull();
  return s;
}

/** Opens the level-up with the Sonic Wave card (index 3) and takes it; run resumed. */
async function evolve(page: Page): Promise<void> {
  await openReadyKnight(page);
  const open = await openNextLevelUp(page);
  expect(open.levelUp!.evolution).toBe('sonicWave');
  await pickUpgrade(page, 3);
  await step(page, FRAME_MS);
}

test.describe('AC-5: the Sonic Wave card', () => {
  test('AC-5: Bash L5 + Sword Mastery L5: the level-up shows 3 normal cards and levelUp.evolution is sonicWave', async ({
    page,
  }) => {
    await openReadyKnight(page);
    const s = await openNextLevelUp(page);
    expect(s.levelUp!.evolution).toBe('sonicWave');
    expect(s.levelUp!.choices).toHaveLength(3);
    expect(s.levelUp!.choices.map((choice) => choice.id)).not.toContain('sonicWave');
  });

  test('AC-5: Bash L4 with Sword Mastery L5 shows no evolution card', async ({ page }) => {
    await openClass(page, 'knight');
    await setSkillOn(page, false, 'bash');
    await takeUpgradeTimes(page, 'bash', 3);
    await takeUpgradeTimes(page, 'swordMastery', 5);
    await setUpgradePool(page, null);
    const s = await openNextLevelUp(page);
    expect(s.levelUp!.evolution).toBeNull();
  });

  test('AC-5: Bash L5 with Sword Mastery L4 shows no evolution card', async ({ page }) => {
    await openClass(page, 'knight');
    await setSkillOn(page, false, 'bash');
    await takeUpgradeTimes(page, 'bash', 4);
    await takeUpgradeTimes(page, 'swordMastery', 4);
    await setUpgradePool(page, null);
    const s = await openNextLevelUp(page);
    expect(s.levelUp!.evolution).toBeNull();
  });

  test('AC-5: skipping the card keeps it on offer at the next level-up', async ({ page }) => {
    await openReadyKnight(page);
    await openNextLevelUp(page);
    await pickUpgrade(page, 0);
    await step(page, 100);
    const next = await openNextLevelUp(page);
    expect(next.levelUp!.evolution).toBe('sonicWave');
    expect((await spearState(page)).evolutions).toEqual([]);
  });

  test('AC-5: key 4 takes Sonic Wave', async ({ page }) => {
    await openReadyKnight(page);
    await openNextLevelUp(page);
    await page.keyboard.press('4');
    await step(page, FRAME_MS);
    const s = await spearState(page);
    expect(s.evolutions).toEqual(['sonicWave']);
    expect(s.levelUp).toBeNull();
  });
});

test.describe('AC-5: after picking Sonic Wave', () => {
  test('AC-5: Sonic Wave is in slot 0 (evolved, level 1), Pierce stays in slot 1, Bash is gone', async ({
    page,
  }) => {
    await evolve(page);
    const s = await spearState(page);
    expect(s.skills.map((skill) => skill.id)).toEqual(['sonicWave', 'pierce']);
    expect(s.skills[0]!.evolved).toBe(true);
    expect(s.skills[0]!.level).toBe(1);
    expect(s.skills[1]!.evolved).toBe(false);
    expect(s.skills.some((skill) => skill.id === 'bash')).toBe(false);
  });

  test('AC-5: Sword Mastery stays at L5 and Sonic Wave is in state().evolutions', async ({
    page,
  }) => {
    await evolve(page);
    const s = await spearState(page);
    expect(s.passives!.swordMastery).toBe(5);
    expect(s.evolutions).toEqual(['sonicWave']);
  });

  test('AC-5: Sonic Wave stats in state(): 56 damage (40 + Sword Mastery L5), 800 ms, length 260, width 40', async ({
    page,
  }) => {
    await evolve(page);
    const wave = await skillState(page, 'sonicWave');
    expect(wave.damage).toBeCloseTo(56, 6);
    expect(wave.cooldownMs).toBe(800);
    expect(wave.range).toBe(260);
    expect(wave.area).toBe(40);
  });

  test('AC-5: Bash, Sonic Wave and Tension Relax are never offered again (30 level-ups, Bash kept in the pool)', async ({
    page,
  }) => {
    await evolve(page);
    // Pin the pool to the Knight entries that cannot trigger another recipe; Bash stays in it on
    // purpose: it must be filtered as retired, not by the pool.
    await setUpgradePool(page, [
      'bash',
      'magnumBreak',
      'provoke',
      'endure',
      'pierce',
      'spearMastery',
      'pecoPecoRide',
    ]);
    for (let round = 0; round < 30; round++) {
      const s = await openNextLevelUp(page);
      const ids = s.levelUp!.choices.map((choice) => choice.id);
      expect(ids, `round ${round}`).not.toContain('bash');
      expect(ids, `round ${round}`).not.toContain('sonicWave');
      expect(s.levelUp!.evolution, `round ${round}`).not.toBe('sonicWave');
      await pickUpgrade(page, 0);
      await step(page, FRAME_MS);
    }
    const end = await spearState(page);
    expect(end.skills.some((skill) => skill.id === 'bash')).toBe(false);
    expect(end.skills.find((skill) => skill.id === 'sonicWave')!.level).toBe(1);
  });
});

test.describe('AC-5: Sonic Wave in play', () => {
  test('AC-5: the first frame fires a line at the nearest enemy for 56 and rolls Fatal Blow once per enemy hit', async ({
    page,
  }) => {
    await evolve(page);
    await spawnRooted(page, [
      { type: 'walker', x: 100, y: 0, hp: HUGE_HP },
      { type: 'walker', x: 200, y: 0, hp: HUGE_HP },
    ]);
    await step(page, FRAME_MS);
    const s = await spearState(page);
    const hits = s.enemyList.map((enemy) => HUGE_HP - enemy.hp);
    // Pierce (7 per thrust, 160 px) also fires its first thrust on this frame: 100 px is in reach, 200 px is not.
    expect(hits[0]).toBeCloseTo(56 + 7, 6);
    expect(hits[1]).toBeCloseTo(56, 6);
    expect(s.lines!.rolls).toBe(2);
  });

  test('AC-5: the line is 260 px long: a lone enemy at 255 px is hit by Sonic Wave, one at 300 px starts no cast', async ({
    page,
  }) => {
    await evolve(page);
    await setSkillOn(page, false, 'pierce');
    await spawnRooted(page, [{ type: 'walker', x: 300, y: 0, hp: HUGE_HP }]);
    await step(page, 500);
    expect((await spearState(page)).lines!.fired).toBe(0);
    await spawnRooted(page, [{ type: 'walker', x: 255, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    const s = await spearState(page);
    expect(s.lines!.fired).toBe(1);
    expect(HUGE_HP - s.enemyList[1]!.hp).toBeCloseTo(56, 6);
  });

  test('AC-5: the line is 40 px wide: an enemy 30 px off the line is hit, 40 px off is not', async ({
    page,
  }) => {
    await evolve(page);
    await setSkillOn(page, false, 'pierce');
    await spawnRooted(page, [
      { type: 'walker', x: 100, y: 0, hp: HUGE_HP },
      { type: 'walker', x: 150, y: 30, hp: HUGE_HP },
      { type: 'walker', x: 150, y: -40, hp: HUGE_HP },
    ]);
    await step(page, FRAME_MS);
    const s = await spearState(page);
    expect(HUGE_HP - s.enemyList[0]!.hp).toBeCloseTo(56, 6);
    expect(HUGE_HP - s.enemyList[1]!.hp).toBeCloseTo(56, 6);
    expect(s.enemyList[2]!.hp).toBe(HUGE_HP);
  });

  test('AC-5: it fires every 800 ms (not at 700 ms, again by 850 ms) and pushes nothing', async ({
    page,
  }) => {
    await evolve(page);
    await setSkillOn(page, false, 'pierce');
    await spawnRooted(page, [{ type: 'walker', x: 100, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    expect((await spearState(page)).lines!.fired).toBe(1);
    await step(page, 700);
    const mid = await spearState(page);
    expect(mid.lines!.fired).toBe(1);
    expect(mid.enemyList[0]!.x).toBeCloseTo(100, 0); // no knockback
    await step(page, 150);
    expect((await spearState(page)).lines!.fired).toBe(2);
  });

  test('AC-5: Fatal Blow stuns some but not all of 40 casts (25 %, seeded, combat stream)', async ({
    page,
  }) => {
    await evolve(page);
    await setSkillOn(page, false, 'pierce');
    await spawnRooted(page, [{ type: 'walker', x: 100, y: 0, hp: 1e9 }]);
    const result = await page.evaluate(() => {
      const api = window.__test!;
      let stunnedFrames = 0;
      let frames = 0;
      for (let frame = 0; frame < 2000 && frames < 40 * 48; frame++) {
        api.step(17);
        frames++;
        const s = api.state() as unknown as { statuses: { list: string[][] } };
        if (s.statuses.list[0]!.includes('stun')) stunnedFrames++;
      }
      const s = api.state() as unknown as { lines: { fired: number; rolls: number } };
      return { stunnedFrames, frames, fired: s.lines.fired, rolls: s.lines.rolls };
    });
    expect(result.fired).toBeGreaterThanOrEqual(40);
    expect(result.rolls).toBe(result.fired);
    expect(result.stunnedFrames).toBeGreaterThan(0);
    expect(result.stunnedFrames).toBeLessThan(result.frames);
  });

  test('AC-5: Pierce still fires from its new slot after the swap (both look slots work: two looks on one frame, then its remaining thrusts)', async ({
    page,
  }) => {
    await evolve(page);
    await spawnRooted(page, [{ type: 'walker', x: 60, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    const s = await spearState(page);
    expect(s.lines!.fired).toBe(2);
    expect(HUGE_HP - s.enemyList[0]!.hp).toBeCloseTo(56 + 7, 6);
    expect(s.lines!.looksVisible).toBe(2);
    await step(page, 150);
    // Sonic Wave hit once (800 ms cooldown), Pierce landed all 3 thrusts.
    expect(HUGE_HP - (await spearState(page)).enemyList[0]!.hp).toBeCloseTo(56 + 21, 6);
  });
});

test.describe('AC-6: Sonic Wave look counter', () => {
  test('AC-6: one wave look shows on a cast and none remain after 300 ms', async ({ page }) => {
    await evolve(page);
    await setSkillOn(page, false, 'pierce');
    await spawnRooted(page, [{ type: 'walker', x: 100, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    expect((await spearState(page)).lines!.looksVisible).toBe(1);
    await step(page, 300);
    // 300 ms after the cast the 800 ms cooldown has not ended, so no new look appeared.
    expect((await spearState(page)).lines!.looksVisible).toBe(0);
  });
});
