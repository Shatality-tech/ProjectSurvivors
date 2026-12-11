import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { setUpgradePool, step } from './helpers/runHooks';
import { takeUpgrade, takeUpgradeTimes } from './helpers/loadout';
import { rootAll } from './helpers/bash';
import { FRAME_MS, HUGE_HP, kit, kitSkill, novaOf, openKit, spawnTough } from './helpers/knightKit';

// Slice 17 AC-3: Provoke (debuff nova: vulnerable, no damage). Common setup:
// ?test=1&seed=1&class=knight, Bash off unless a case uses it, spawning off, pickup off,
// invincible, player idle at (0, 0). Enemies are rooted so they stay where they were spawned.

async function openWithProvoke(page: Page, level = 1): Promise<void> {
  await openKit(page);
  await takeUpgradeTimes(page, 'provoke', level);
  await setUpgradePool(page, null);
}

/** Spawns unkillable walkers at the given spots and roots them. */
async function parkWalkers(page: Page, spots: { x: number; y: number }[]): Promise<void> {
  for (const spot of spots) await spawnTough(page, 'walker', spot);
  await rootAll(page);
}

test('AC-3: the first frame makes the two walkers inside 150 px vulnerable, the one at 200 px gets nothing, no damage, no number', async ({
  page,
}) => {
  await openWithProvoke(page);
  await parkWalkers(page, [
    { x: 100, y: 0 },
    { x: 0, y: 140 },
    { x: 200, y: 0 },
  ]);
  await step(page, FRAME_MS);
  const s = await kit(page);
  expect(s.enemyList).toHaveLength(3);
  expect(s.statuses.list[0]).toContain('vulnerable');
  expect(s.statuses.list[1]).toContain('vulnerable');
  expect(s.statuses.list[2]).not.toContain('vulnerable');
  for (const enemy of s.enemyList) expect(enemy.hp).toBeCloseTo(HUGE_HP, 6);
  expect(s.feel!.damageNumbers).toBe(0);
  expect(s.feel!.lastDamageText).toBe('');
});

test('AC-3: the skill reports vulnerable +15% for 3000 ms at L1', async ({ page }) => {
  await openWithProvoke(page);
  const skill = await kitSkill(page, 'provoke');
  expect(skill.level).toBe(1);
  expect(skill.effectDurationMs).toBe(3000);
  expect(skill.effectStrength).toBeCloseTo(0.15, 9);
  expect(skill.range).toBe(150);
  expect(skill.damage).toBe(0);
  expect(skill.cooldownMs).toBe(6000);
});

test('AC-3: vulnerable ends 3000 ms after it was applied', async ({ page }) => {
  await openWithProvoke(page);
  await parkWalkers(page, [{ x: 100, y: 0 }]);
  await step(page, FRAME_MS);
  expect((await kit(page)).statuses.list[0]).toContain('vulnerable');
  await step(page, 2900);
  expect((await kit(page)).statuses.list[0]).toContain('vulnerable');
  await step(page, 150);
  expect((await kit(page)).statuses.list[0]).not.toContain('vulnerable');
});

test('AC-3: the next Provoke fires 6000 ms after the first', async ({ page }) => {
  await openWithProvoke(page);
  await parkWalkers(page, [{ x: 100, y: 0 }]);
  const fireTimes: number[] = [];
  let wasVisible = false;
  for (let frame = 0; frame < 420; frame++) {
    await step(page, FRAME_MS);
    const s = await kit(page);
    const visible = s.novas!.find((nova) => nova.skill === 'provoke')!.ringVisible;
    if (visible && !wasVisible) fireTimes.push(s.elapsedMs);
    wasVisible = visible;
  }
  expect(fireTimes).toHaveLength(2);
  const gap = fireTimes[1]! - fireTimes[0]!;
  expect(gap).toBeGreaterThanOrEqual(6000 - 1e-6);
  expect(gap).toBeLessThan(6000 + FRAME_MS);
});

test('AC-3: with Bash on, Provoke fires first in the frame, so Bash first hit shows 23 (20 x 1.15)', async ({
  page,
}) => {
  await openKit(page, { bashOn: true });
  await takeUpgrade(page, 'provoke');
  await setUpgradePool(page, null);
  await parkWalkers(page, [{ x: 50, y: 0 }]);
  await step(page, FRAME_MS);
  const s = await kit(page);
  expect(s.strikes!.fired).toBe(1);
  expect(s.feel!.lastDamageText).toBe('23');
  expect(s.enemyList[0]!.hp).toBeCloseTo(HUGE_HP - 23, 6);
});

test("AC-3: Provoke's ring uses its own texture key while Magnum Break's stays its own (both owned)", async ({
  page,
}) => {
  await openKit(page);
  await takeUpgrade(page, 'magnumBreak');
  await takeUpgrade(page, 'provoke');
  await setUpgradePool(page, null);
  const novas = (await kit(page)).novas!;
  expect(novas.map((nova) => nova.skill)).toEqual(['magnumBreak', 'provoke']);
  const magnum = await novaOf(page, 'magnumBreak');
  const provoke = await novaOf(page, 'provoke');
  expect(provoke.textureKey).not.toBe(magnum.textureKey);
  expect(provoke.textureKey).toContain('provoke');
  expect(magnum.textureKey).toContain('magnumBreak');
});

test('AC-3: with no enemy within 150 px nothing fires and the cooldown stays ready', async ({
  page,
}) => {
  await openWithProvoke(page);
  await parkWalkers(page, [{ x: 200, y: 0 }]);
  await step(page, 3000);
  let s = await kit(page);
  expect(s.statuses.list[0]).not.toContain('vulnerable');
  expect((await novaOf(page, 'provoke')).ringVisible).toBe(false);

  // A walker comes into range: Provoke fires on the very next frame, as it was still ready.
  await spawnTough(page, 'walker', { x: 100, y: 0 });
  await rootAll(page);
  await step(page, FRAME_MS);
  s = await kit(page);
  expect((await novaOf(page, 'provoke')).ringVisible).toBe(true);
  expect(s.statuses.list.filter((list) => list.includes('vulnerable')).length).toBeGreaterThan(0);
});

test('AC-3: at L5 the radius is 210 px and vulnerable is +25% for 4000 ms', async ({ page }) => {
  await openWithProvoke(page, 5);
  const skill = await kitSkill(page, 'provoke');
  expect(skill.level).toBe(5);
  expect(skill.range).toBeCloseTo(210, 6);
  expect(skill.effectStrength).toBeCloseTo(0.25, 9);
  expect(skill.effectDurationMs).toBe(4000);

  await parkWalkers(page, [
    { x: 200, y: 0 },
    { x: 230, y: 0 },
  ]);
  await step(page, FRAME_MS);
  let s = await kit(page);
  expect(s.statuses.list[0]).toContain('vulnerable');
  expect(s.statuses.list[1]).not.toContain('vulnerable');

  await step(page, 3900);
  s = await kit(page);
  expect(s.statuses.list[0]).toContain('vulnerable');
  await step(page, 150);
  s = await kit(page);
  expect(s.statuses.list[0]).not.toContain('vulnerable');
});

test('AC-3: L3 reports +20% vulnerable and L4 4000 ms', async ({ page }) => {
  await openWithProvoke(page, 3);
  expect((await kitSkill(page, 'provoke')).effectStrength).toBeCloseTo(0.2, 9);
  expect((await kitSkill(page, 'provoke')).effectDurationMs).toBe(3000);
  await takeUpgrade(page, 'provoke');
  await setUpgradePool(page, null);
  expect((await kitSkill(page, 'provoke')).effectDurationMs).toBe(4000);
});

test('AC-6: Provoke draws no combat RNG: the Bash L5 Fatal Blow outcomes are the same with and without it', async ({
  page,
}) => {
  /** Runs Bash L5 against a rooted walker for 6 s and lists the stun state at each roll. */
  async function fatalBlowOutcomes(withProvoke: boolean): Promise<boolean[]> {
    await openKit(page, { bashOn: true });
    if (withProvoke) await takeUpgrade(page, 'provoke');
    await takeUpgradeTimes(page, 'bash', 4);
    await setUpgradePool(page, null);
    await parkWalkers(page, [{ x: 50, y: 0 }]);
    return page.evaluate(() => {
      const api = window.__test!;
      const read = () =>
        api.state() as unknown as {
          strikes: { rolls: number };
          statuses: { list: string[][] };
        };
      const outcomes: boolean[] = [];
      let rolls = read().strikes.rolls;
      for (let frame = 0; frame < 360; frame++) {
        api.step(17);
        const s = read();
        if (s.strikes.rolls > rolls) outcomes.push(s.statuses.list[0]!.includes('stun'));
        rolls = s.strikes.rolls;
      }
      return outcomes;
    });
  }
  const without = await fatalBlowOutcomes(false);
  const withProvoke = await fatalBlowOutcomes(true);
  expect(without.length).toBeGreaterThanOrEqual(5);
  expect(withProvoke).toEqual(without);
});
