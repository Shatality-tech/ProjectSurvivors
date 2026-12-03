import { expect, test } from '@playwright/test';
import { setInvincible, setUpgradePool, state, step } from './helpers/runHooks';
import { takeUpgrade, takeUpgradeTimes } from './helpers/loadout';
import { levelUpOnce, openClass } from './helpers/bash';
import {
  FRAME_MS,
  kit,
  kitSkill,
  openKit,
  pauseWithEsc,
  resumeWithEsc,
  spawnTough,
  stepUntilKit,
} from './helpers/knightKit';

// Slice 17 AC-5: the class passives Sword Mastery (+8% melee damage per level) and Increase HP
// Recovery (+0.5 HP/s per level, run clock). Common setup: ?test=1&seed=1&class=knight, Bash off
// unless a case uses it, spawning off, pickup off, invincible unless the case needs damage.

const KNIGHT_HP = 140;
const WALKER_CONTACT = 8;
// Knight DEF (slice 42): every contact hit on the Knight is multiplied by 0.75, on top of buff cuts.
const KNIGHT_DEF = 0.75;

test('AC-5: Sword Mastery L3 gives Bash 24.8 damage and Magnum Break about 14.88 (+24%)', async ({
  page,
}) => {
  await openKit(page, { bashOn: true });
  await takeUpgrade(page, 'magnumBreak');
  await takeUpgradeTimes(page, 'swordMastery', 3);
  await setUpgradePool(page, null);
  expect((await kit(page)).passives!.swordMastery).toBe(3);
  expect((await kitSkill(page, 'bash')).damage).toBeCloseTo(24.8, 6);
  expect((await kitSkill(page, 'magnumBreak')).damage).toBeCloseTo(14.88, 6);
});

test('AC-5: a skill taken after Sword Mastery gets the bonus too', async ({ page }) => {
  await openKit(page, { bashOn: true });
  await takeUpgradeTimes(page, 'swordMastery', 1);
  expect((await kitSkill(page, 'bash')).damage).toBeCloseTo(21.6, 6);
  await takeUpgrade(page, 'magnumBreak');
  expect((await kitSkill(page, 'magnumBreak')).damage).toBeCloseTo(12.96, 6);
});

// Was Might L2 + Sword Mastery L3 + fire bonus (32.8); the Knight has no Might since 2026-12-01
// (owner). The Might case stays in the SkillLoadout unit test (AC-5, 32.8).
test('AC-5: with Sword Mastery L3 and the fire bonus on top, Bash is about 28.8 = 20 x (1 + 0.24 + 0.20)', async ({
  page,
}) => {
  await openKit(page, { bashOn: true });
  await takeUpgradeTimes(page, 'swordMastery', 3);
  await takeUpgrade(page, 'magnumBreak');
  await setUpgradePool(page, null);
  // Without the fire bonus: 20 x 1.24.
  expect((await kitSkill(page, 'bash')).damage).toBeCloseTo(24.8, 6);

  await spawnTough(page, 'brute', { x: 20, y: 0 });
  await step(page, FRAME_MS);
  const s = await kit(page);
  expect(s.timedBonuses![0]!.active).toBe(true);
  expect(s.skills.find((skill) => skill.id === 'bash')!.damage).toBeCloseTo(28.8, 6);
});

test('AC-5: Increase HP Recovery L2: one walker hit takes HP to 134 / 140, then 5000 ms of regeneration heals to 139 (+-0.1), even with invincibility on', async ({
  page,
}) => {
  await openKit(page, { mortal: true });
  await takeUpgradeTimes(page, 'hpRecovery', 2);
  await setUpgradePool(page, null);
  expect((await kit(page)).passives!.hpRecovery).toBe(2);

  await spawnTough(page, 'walker', { x: 0, y: 0 });
  const hit = await stepUntilKit(page, (s) => s.player!.hp < KNIGHT_HP - 1, 200);
  expect(hit.player!.hp).toBeCloseTo(KNIGHT_HP - WALKER_CONTACT * KNIGHT_DEF, 1);
  await setInvincible(page, true);

  const before = (await kit(page)).player!.hp;
  await step(page, 5000);
  const healed = (await kit(page)).player!.hp;
  expect(Math.abs(healed - (before + 5))).toBeLessThanOrEqual(0.1);
  expect(Math.abs(healed - 139)).toBeLessThanOrEqual(0.2);
});

test('AC-5: regeneration never goes above max HP', async ({ page }) => {
  await openKit(page, { mortal: true });
  await takeUpgradeTimes(page, 'hpRecovery', 5);
  await setUpgradePool(page, null);
  await spawnTough(page, 'walker', { x: 0, y: 0 });
  await stepUntilKit(page, (s) => s.player!.hp < KNIGHT_HP - 1, 200);
  await setInvincible(page, true);
  await step(page, 10000);
  const s = await kit(page);
  expect(s.player!.hp).toBe(KNIGHT_HP);
  expect(s.player!.maxHp).toBe(KNIGHT_HP);
});

test('AC-5: no regeneration while paused', async ({ page }) => {
  await openKit(page, { mortal: true });
  await takeUpgradeTimes(page, 'hpRecovery', 2);
  await setUpgradePool(page, null);
  await spawnTough(page, 'walker', { x: 0, y: 0 });
  await stepUntilKit(page, (s) => s.player!.hp < KNIGHT_HP - 1, 200);
  await setInvincible(page, true);
  await pauseWithEsc(page);
  const hpAtPause = (await kit(page)).player!.hp;
  await step(page, 5000);
  expect((await kit(page)).player!.hp).toBe(hpAtPause);
  await resumeWithEsc(page);
  await step(page, 1000);
  expect((await kit(page)).player!.hp).toBeGreaterThan(hpAtPause);
});

test('AC-5: without Increase HP Recovery nothing regenerates', async ({ page }) => {
  await openKit(page, { mortal: true });
  await spawnTough(page, 'walker', { x: 0, y: 0 });
  await stepUntilKit(page, (s) => s.player!.hp < KNIGHT_HP - 1, 200);
  await setInvincible(page, true);
  const before = (await kit(page)).player!.hp;
  await step(page, 5000);
  expect((await kit(page)).player!.hp).toBe(before);
});

test('AC-5: both class passives appear only in a Knight cards: a Wizard offered only them sees Heal', async ({
  page,
}) => {
  await openClass(page, 'wizard');
  await setUpgradePool(page, ['swordMastery', 'hpRecovery']);
  for (let i = 0; i < 3; i++) {
    for (const id of await levelUpOnce(page, 0)) expect(id).toBe('heal');
  }
});

test('AC-5: a Knight offered only the class passives sees them and Heal, nothing else', async ({
  page,
}) => {
  await openClass(page, 'knight');
  await setUpgradePool(page, ['swordMastery', 'hpRecovery']);
  const offered = new Set<string>();
  for (let i = 0; i < 6; i++) {
    for (const id of await levelUpOnce(page, 0)) offered.add(id);
  }
  expect(offered.has('swordMastery') || offered.has('hpRecovery')).toBe(true);
  for (const id of offered) expect(['swordMastery', 'hpRecovery', 'heal']).toContain(id);
  const s = await state(page);
  expect(s.level).toBeGreaterThan(6);
});
