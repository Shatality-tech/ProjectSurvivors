import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { xpToNext } from '../../src/progression/rules/xpCurve';
import {
  NEUTRAL_STATS,
  grantXp,
  open,
  pickUpgrade,
  setInvincible,
  setStats,
  setUpgradePool,
  spendStat,
  step,
  type StatId,
  type StatValuesInput,
} from './helpers/runHooks';
import { bringBashToLevel, openClass, rootAll } from './helpers/bash';
import { setSkillOn, takeUpgrade, takeUpgradeTimes } from './helpers/loadout';
import { buffOf, kit, openKit, spawnTough } from './helpers/knightKit';
import { openSpearRun, spawnRooted, skillState, spearState } from './helpers/spear';
import { FRAME_MS, HUGE_HP, openEvolved, spawnRootedAt, stepUntilState } from './helpers/union';

// Slice 43b (docs/slices/43b-crit-knockback-durations-bonuses.md) AC-1..AC-5 on the running game
// (AC-6 is balance/bench/soak, run by the main session). Hooks and state used: setStats, setSkills,
// setPickup, spendStat, state().combat { crits, lastCrit, lastPush, lastStatus } and
// state().stats.effects (knockbackBonus, statusDurationBonus, critChance, meleeAreaBonus,
// intPoints, steps, enchantBladeAdd). Knight runs start from NEUTRAL_STATS (all 1s) unless a test
// says "shipped" (the class base stats); then the only effect under test is the one a test sets.

const KNIGHT_BASE: StatValuesInput = { str: 5, agi: 2, vit: 5, int: 1, dex: 2, luk: 1 };
const with1 = (id: StatId, value: number): StatValuesInput => ({ ...NEUTRAL_STATS, [id]: value });

interface CombatState {
  crits: number;
  lastCrit: { sourceId: string; amount: number } | null;
  lastPush: { strengthPx: number } | null;
  lastStatus: { status: string; durationMs: number } | null;
}
interface EffectsState {
  damageBonus: number;
  maxHpAdd: number;
  critChance: number;
  knockbackBonus: number;
  statusDurationBonus: number;
  meleeAreaBonus: number;
  intPoints: number;
  enchantBladeAdd: number;
  steps: Record<StatId, number>;
}
interface EffectsFullState {
  strikes: { hits: number; lastLaunchPathPx: number | null } | null;
  elapsedMs: number;
  overlay: 'levelUp' | 'pause' | null;
  combat: CombatState | null;
  procs: { rolls: number; blocks: number; reflects: number; reflectHits: number } | null;
  damage: { source: string; total: number }[];
  skills: { id: string; damage: number; range: number; area: number }[];
  enemyList: { type: string; x: number; y: number; hp: number }[];
  stats: {
    values: StatValuesInput | null;
    points: number;
    effects: EffectsState;
  };
  player: { hp: number; maxHp: number } | null;
  callOut: { visible: boolean; text: string; shownCount: number } | null;
  levelUp: { choices: { id: string; level: number }[] } | null;
  pause: { stats: string[] | null } | null;
}

const read = (page: Page): Promise<EffectsFullState> =>
  page.evaluate(() => window.__test!.state() as unknown as EffectsFullState);

const combatOf = async (page: Page): Promise<CombatState> => {
  const combat = (await read(page)).combat;
  expect(combat, 'state().combat').not.toBeNull();
  return combat!;
};

/** Steps `totalMs` of run time in 1000 ms chunks. */
async function stepLong(page: Page, totalMs: number): Promise<void> {
  for (let done = 0; done < totalMs; done += 1000) await step(page, 1000);
}

/** Answers level-ups with card 0 until none is open. */
async function resolveAll(page: Page): Promise<void> {
  for (let guard = 0; guard < 60; guard++) {
    if ((await read(page)).overlay !== 'levelUp') return;
    await pickUpgrade(page, 0);
  }
  throw new Error('level-ups never ran out');
}

/**
 * Knight with Bash only (neutral stats except `luk`), pickup off, four unkillable rooted walkers
 * inside Bash's reach and splash so every cast hits several enemies. Amendment 5 shape.
 */
async function openBashCrowd(page: Page, luk: number, query?: string): Promise<void> {
  if (query === undefined) await openClass(page, 'knight');
  else {
    await page.goto(query);
    await page.waitForFunction(() => window.__test?.ready === true);
    await setStats(page, NEUTRAL_STATS);
    await page.evaluate(() => {
      const api = window.__test as unknown as {
        setSpawning(on: boolean): void;
        setPickup(on: boolean): void;
        setInvincible(on: boolean): void;
      };
      api.setSpawning(false);
      api.setPickup(false);
      api.setInvincible(true);
    });
  }
  await setStats(page, with1('luk', luk));
  await spawnRooted(page, [
    { type: 'walker', x: 60, y: 0 },
    { type: 'walker', x: 70, y: 0 },
    { type: 'walker', x: 60, y: 10 },
    { type: 'walker', x: 70, y: 10 },
  ]);
}

const bashTotal = (state: EffectsFullState): number =>
  state.damage.find((row) => row.source === 'bash')?.total ?? 0;

test.describe('AC-1: crit', () => {
  test('AC-1: LUK 31 reads 36 % crit chance (30 points + 3 steps) in state().stats.effects', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await setStats(page, with1('luk', 31));
    const effects = (await read(page)).stats.effects;
    expect(effects.critChance).toBeCloseTo(0.36, 9);
    expect(effects.steps.luk).toBe(3);
  });

  test('AC-1: LUK 31, Bash for 30 s on seed 1: crits > 0 and the tally is (hits - crits) x d + crits x 1.5 d', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openBashCrowd(page, 31);
    expect((await combatOf(page)).crits).toBe(0);
    await stepLong(page, 30_000);
    const end = await read(page);
    const combat = end.combat!;
    const hits = end.strikes!.hits;
    const bashDamage = end.skills.find((skill) => skill.id === 'bash')!.damage;
    expect(hits).toBeGreaterThan(30);
    expect(combat.crits).toBeGreaterThan(0);
    expect(combat.crits).toBeLessThan(hits);
    expect(bashTotal(end)).toBeCloseTo(
      (hits - combat.crits) * bashDamage + combat.crits * 1.5 * bashDamage,
      3,
    );
    // The latest crit is exactly 1.5 x the non-crit hit and names its source.
    expect(combat.lastCrit).not.toBeNull();
    expect(combat.lastCrit!.sourceId).toBe('bash');
    expect(combat.lastCrit!.amount).toBeCloseTo(1.5 * bashDamage, 6);
  });

  test('AC-1: the observed crit share over 30 s is near 36 % (between 20 % and 55 %)', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openBashCrowd(page, 31);
    await stepLong(page, 30_000);
    const end = await read(page);
    const share = end.combat!.crits / end.strikes!.hits;
    expect(share).toBeGreaterThan(0.2);
    expect(share).toBeLessThan(0.55);
  });

  test('AC-1: with LUK 1 crits stays 0 and lastCrit stays null; the tally is hits x d exactly', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openBashCrowd(page, 1);
    await stepLong(page, 30_000);
    const end = await read(page);
    expect(end.combat!.crits).toBe(0);
    expect(end.combat!.lastCrit).toBeNull();
    const bashDamage = end.skills.find((skill) => skill.id === 'bash')!.damage;
    expect(bashTotal(end)).toBeCloseTo(end.strikes!.hits * bashDamage, 3);
  });

  test('AC-1: two page loads with the same seed give the same crits and the same Bash total', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const runs: { crits: number; total: number }[] = [];
    for (let run = 0; run < 2; run++) {
      await openBashCrowd(page, 31, '/?test=1&seed=1&class=knight');
      await stepLong(page, 15_000);
      const end = await read(page);
      runs.push({ crits: end.combat!.crits, total: bashTotal(end) });
    }
    expect(runs[0]!.crits).toBeGreaterThan(0);
    expect(runs[1]).toEqual(runs[0]);
  });

  test('AC-1: edge: LUK 99 (98 points + 9 steps = 116 %) crits every Bash hit', async ({
    page,
  }) => {
    await openBashCrowd(page, 99);
    expect((await read(page)).stats.effects.critChance).toBeGreaterThanOrEqual(1);
    await stepLong(page, 5000);
    const end = await read(page);
    expect(end.strikes!.hits).toBeGreaterThan(0);
    expect(end.combat!.crits).toBe(end.strikes!.hits);
  });

  test('AC-1: neutral and Wizard runs have crits 0 (no stats, no crit)', async ({ page }) => {
    await open(page, '?test=1&seed=1');
    await step(page, 5000);
    expect((await combatOf(page)).crits).toBe(0);
    expect((await read(page)).combat!.lastCrit).toBeNull();
  });
});

test.describe('AC-2: Counter Attack sure crit', () => {
  test('AC-2: at neutral stats the first block answer deals 60 (40 x 1.5), lastCrit is counterAttack 60, crits is 1', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openSpearRun(page, [['counterAttack', 1]]);
    await setInvincible(page, false);
    await spawnRooted(page, [{ type: 'walker', x: 0, y: 0, hp: HUGE_HP }]);
    expect((await read(page)).stats.effects.critChance).toBe(0);
    let blocks = 0;
    for (let chunk = 0; chunk < 600 && blocks === 0; chunk++) {
      await step(page, 100);
      blocks = (await read(page)).procs!.blocks;
    }
    expect(blocks, 'a block within 60 s').toBe(1);
    const end = await read(page);
    expect(end.combat!.lastCrit).toEqual({ sourceId: 'counterAttack', amount: 60 });
    expect(end.combat!.crits).toBe(1);
    expect(end.enemyList[0]!.hp).toBeCloseTo(HUGE_HP - 60, 6);
  });

  test('AC-2: every block answer crits (crits equals blocks) over many contacts at L5', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openSpearRun(page, [['counterAttack', 5]]);
    await setInvincible(page, false);
    await spawnRooted(page, [{ type: 'walker', x: 0, y: 0, hp: HUGE_HP }]);
    for (let chunk = 0; chunk < 300 && (await read(page)).procs!.blocks < 4; chunk++) {
      await step(page, 100);
    }
    const end = await read(page);
    expect(end.procs!.blocks).toBeGreaterThanOrEqual(4);
    expect(end.combat!.crits).toBe(end.procs!.blocks);
    expect(end.enemyList[0]!.hp).toBeCloseTo(HUGE_HP - 60 * end.procs!.blocks, 6);
  });

  test('AC-2: Death Bound reflects never crit: at LUK 99 crits only counts block answers', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openEvolved(page, {
      ids: ['counterAttack', 'hpRecovery'],
      picks: ['deathBound'],
      mortal: true,
    });
    await setStats(page, with1('luk', 99));
    await spawnRootedAt(page, [{ type: 'walker', x: 0, y: 0, hp: HUGE_HP }]);
    await setStats(page, with1('luk', 99));
    const end = await stepUntilState(page, (state) => (state.procs?.reflects ?? 0) >= 2, 3000);
    const full = await read(page);
    expect(end.procs!.reflectHits).toBeGreaterThan(0);
    // Death Bound's own block answer rolls (100 % here); the reflect hits are never crits.
    expect(full.combat!.crits).toBeLessThanOrEqual(full.procs!.blocks);
  });
});

test.describe('AC-3: STR knockback and Knight melee area', () => {
  test('AC-3: STR 11 reads knockbackBonus 0.2 and meleeAreaBonus 0.2', async ({ page }) => {
    await openClass(page, 'knight');
    await setStats(page, with1('str', 11));
    const effects = (await read(page)).stats.effects;
    expect(effects.knockbackBonus).toBeCloseTo(0.2, 9);
    expect(effects.meleeAreaBonus).toBeCloseTo(0.2, 9);
  });

  test('AC-3: neutral stats: Magnum Break pushes 40 px and nothing has been pushed before the cast', async ({
    page,
  }) => {
    await openKit(page);
    await takeUpgrade(page, 'magnumBreak');
    await setUpgradePool(page, null);
    expect((await combatOf(page)).lastPush).toBeNull();
    await spawnTough(page, 'walker', { x: 60, y: 0 });
    await step(page, FRAME_MS);
    expect((await combatOf(page)).lastPush!.strengthPx).toBeCloseTo(40, 6);
  });

  test('AC-3: STR 11: Magnum Break pushes 40 x 1.2 = 48 px', async ({ page }) => {
    await openKit(page);
    await setStats(page, with1('str', 11));
    await takeUpgrade(page, 'magnumBreak');
    await setUpgradePool(page, null);
    await spawnTough(page, 'walker', { x: 60, y: 0 });
    await step(page, FRAME_MS);
    expect((await combatOf(page)).lastPush!.strengthPx).toBeCloseTo(48, 6);
  });

  test('AC-3: shipped Knight STR 5 pushes 40 x 1.08 = 43.2 px', async ({ page }) => {
    await open(page, '?test=1&seed=1&class=knight', true, false);
    await setSkillOn(page, false, 'bash');
    await takeUpgrade(page, 'magnumBreak');
    await setUpgradePool(page, null);
    await spawnTough(page, 'walker', { x: 60, y: 0 });
    await step(page, FRAME_MS);
    expect((await combatOf(page)).lastPush!.strengthPx).toBeCloseTo(43.2, 6);
  });

  test('AC-3: STR 11: Bash reach 110 x 1.2 = 132 px; STR 1 keeps 110; splash grows 20 %', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    const neutral = (await read(page)).skills.find((skill) => skill.id === 'bash')!;
    expect(neutral.range).toBe(110);
    await setStats(page, with1('str', 11));
    const boosted = (await read(page)).skills.find((skill) => skill.id === 'bash')!;
    expect(boosted.range).toBeCloseTo(132, 6);
    expect(boosted.area).toBeCloseTo(neutral.area * 1.2, 6);
  });

  test('AC-3: STR 11 does not change a non-melee skill (Pierce range)', async ({ page }) => {
    await openSpearRun(page, [['pierce', 1]]);
    const before = await skillState(page, 'pierce');
    await setStats(page, with1('str', 11));
    const after = await skillState(page, 'pierce');
    expect(after.range).toBeCloseTo(before.range, 6);
  });

  test('AC-3: Provoke pulls are not scaled: the pulled walker lands where it does at neutral STR, and no push is recorded', async ({
    page,
  }) => {
    const pulledX: number[] = [];
    for (const str of [1, 11]) {
      await openKit(page);
      await setStats(page, with1('str', str));
      await takeUpgrade(page, 'provoke');
      await setUpgradePool(page, null);
      await spawnTough(page, 'walker', { x: 140, y: 0 });
      await rootAll(page);
      await step(page, 100);
      const s = await read(page);
      expect(s.combat!.lastPush, `STR ${str}`).toBeNull();
      pulledX.push(s.enemyList[0]!.x);
    }
    expect(pulledX[1]).toBeCloseTo(pulledX[0]!, 6);
  });

  test('AC-3: Bowling Bash launch path scales with STR (STR 11 is 1.2 x the neutral path)', async ({
    page,
  }) => {
    const paths: number[] = [];
    for (const str of [1, 11]) {
      await openSpearRun(page, [['bowlingBash', 1]]);
      await setStats(page, with1('str', str));
      await spawnRooted(page, [{ type: 'walker', x: 50, y: 0, hp: 100 }]);
      await step(page, FRAME_MS * 2);
      const path = (await read(page)).strikes!.lastLaunchPathPx;
      expect(path, `STR ${str}`).not.toBeNull();
      paths.push(path!);
    }
    expect(paths[0]).toBeGreaterThan(0);
    expect(paths[1]).toBeCloseTo(paths[0]! * 1.2, 6);
  });

  test('AC-3: edge: Bash splash and reach with STR 99 (98 points = +196 %) are range 110 x 2.96', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await setStats(page, with1('str', 99));
    const bash = (await read(page)).skills.find((skill) => skill.id === 'bash')!;
    expect(bash.range).toBeCloseTo(110 * (1 + 98 * 0.02), 6);
  });
});

test.describe('AC-4: INT durations and Enchant Blade', () => {
  /** Bash L5 on four rooted, unkillable walkers; steps 1 s at a time until a stun lands. */
  async function firstStunMs(page: Page, int: number): Promise<number> {
    await openClass(page, 'knight');
    await bringBashToLevel(page, 5);
    await setStats(page, with1('int', int));
    await spawnRooted(page, [
      { type: 'walker', x: 60, y: 0 },
      { type: 'walker', x: 70, y: 0 },
    ]);
    for (let second = 0; second < 90; second++) {
      await step(page, 1000);
      const status = (await combatOf(page)).lastStatus;
      if (status !== null && status.status === 'stun') return status.durationMs;
    }
    throw new Error('no stun landed in 90 s');
  }

  test('AC-4: INT 1: Bash L5 stun lasts 1000 ms', async ({ page }) => {
    test.setTimeout(120_000);
    expect(await firstStunMs(page, 1)).toBeCloseTo(1000, 6);
  });

  test('AC-4: INT 11: Bash L5 stun lasts 1000 x 1.2 = 1200 ms on a normal enemy', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    expect(await firstStunMs(page, 11)).toBeCloseTo(1200, 6);
  });

  test('AC-4: INT 11: Endure lasts 2000 x 1.2 = 2400 ms (untilMs - elapsed on its first active frame)', async ({
    page,
  }) => {
    await openKit(page, { mortal: true });
    await setStats(page, with1('int', 11));
    await takeUpgradeTimes(page, 'endure', 1);
    await setUpgradePool(page, null);
    await spawnTough(page, 'walker', { x: 0, y: 0 });
    const hit = await stepUntilState(
      page,
      (state) => (state.buffs ?? []).some((buff) => buff.skill === 'endure' && buff.active),
      200,
    );
    const buff = await buffOf(page, 'endure');
    const elapsed = (await kit(page)).elapsedMs;
    expect(hit.elapsedMs).toBeGreaterThan(0);
    // The hit landed inside the contact callback: the clock it saw is at most two frames before ours.
    expect(buff.untilMs).toBeGreaterThan(elapsed + 2400 - 2 * FRAME_MS);
    expect(buff.untilMs).toBeLessThanOrEqual(elapsed + 2400 + 1e-6);
  });

  test('AC-4: INT 11 reads statusDurationBonus 0.2, intPoints 10', async ({ page }) => {
    await openClass(page, 'knight');
    await setStats(page, with1('int', 11));
    const effects = (await read(page)).stats.effects;
    expect(effects.statusDurationBonus).toBeCloseTo(0.2, 9);
    expect(effects.intPoints).toBe(10);
  });

  /** Knight with Bash and Pierce, Spear and Sword Mastery at Lv 5 and Enchant Blade taken. */
  async function openEnchantBlade(page: Page, int: number, setBefore: boolean): Promise<void> {
    await openClass(page, 'knight');
    if (setBefore) await setStats(page, with1('int', int));
    await takeUpgrade(page, 'pierce');
    for (const id of ['spearMastery', 'swordMastery']) await takeUpgradeTimes(page, id, 5);
    await setUpgradePool(page, null);
    await step(page, 100);
    await grantXp(page, xpToNext(1) * 1000);
    await step(page, 100);
    const open = await spearState(page);
    expect(open.levelUp!.evolution).toBe('enchantBlade');
    await pickUpgrade(page, 3);
    await step(page, FRAME_MS);
    if (!setBefore) await setStats(page, with1('int', int));
  }

  test('AC-4: Enchant Blade at INT 1: enchantBladeAdd is 4 and Pierce hits for (7 + 4) x 1.55 = 17.05', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openEnchantBlade(page, 1, true);
    expect((await read(page)).stats.effects.enchantBladeAdd).toBeCloseTo(4, 9);
    expect((await skillState(page, 'pierce')).damage).toBeCloseTo(17.05, 6);
  });

  test('AC-4: Enchant Blade at INT 11: enchantBladeAdd is 8 and Pierce hits for (7 + 8) x 1.55 = 23.25', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openEnchantBlade(page, 11, true);
    expect((await read(page)).stats.effects.enchantBladeAdd).toBeCloseTo(8, 9);
    expect((await skillState(page, 'pierce')).damage).toBeCloseTo(23.25, 6);
  });

  test('AC-4: raising INT after Enchant Blade was taken updates the add (setStats re-applies passives)', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openEnchantBlade(page, 11, false);
    expect((await read(page)).stats.effects.enchantBladeAdd).toBeCloseTo(8, 9);
    expect((await skillState(page, 'pierce')).damage).toBeCloseTo(23.25, 6);
  });

  test('AC-4: without Enchant Blade enchantBladeAdd is 0 whatever the INT', async ({ page }) => {
    await openClass(page, 'knight');
    await setStats(page, with1('int', 11));
    expect((await read(page)).stats.effects.enchantBladeAdd).toBe(0);
  });
});

test.describe('AC-5: every-10 bonuses', () => {
  test('AC-5: STR 9 with 2 points: raising STR to 10 gives step 1, +4 % damage on top, and calls out "STR 10!"', async ({
    page,
  }) => {
    await open(page, '?test=1&seed=1&class=knight', true, false);
    await setStats(page, { ...KNIGHT_BASE, str: 9 });
    await grantXp(page, xpToNext(1) + xpToNext(2));
    await step(page, 100);
    const before = await read(page);
    expect(before.overlay).toBe('levelUp');
    expect(before.stats.points).toBe(2);
    expect(before.stats.effects.steps.str).toBe(0);
    expect(before.stats.effects.damageBonus).toBeCloseTo(0.12, 9);
    expect(await spendStat(page, 'str')).toBe(true);
    const after = await read(page);
    expect(after.stats.values!.str).toBe(10);
    expect(after.stats.points).toBe(1);
    expect(after.stats.effects.steps.str).toBe(1);
    // 9 points x 1.5 % plus the step 4 %.
    expect(after.stats.effects.damageBonus).toBeCloseTo(0.135 + 0.04, 9);
    await resolveAll(page);
    await step(page, FRAME_MS);
    const callOut = (await read(page)).callOut!;
    expect(callOut.visible).toBe(true);
    expect(callOut.text).toBe('STR 10!');
  });

  test('AC-5: a raise that does not reach a step (STR 5 to 6) calls out nothing', async ({
    page,
  }) => {
    await open(page, '?test=1&seed=1&class=knight&level=2', true, false);
    expect(await spendStat(page, 'str')).toBe(true);
    await resolveAll(page);
    await step(page, FRAME_MS);
    const callOut = (await read(page)).callOut!;
    expect(callOut.text).not.toMatch(/^STR \d+!$/);
  });

  test('AC-5: the pause line shows the step after the raise (STR 10 line has a "★")', async ({
    page,
  }) => {
    await open(page, '?test=1&seed=1&class=knight', true, false);
    await setStats(page, { ...KNIGHT_BASE, str: 9 });
    await grantXp(page, xpToNext(1));
    await step(page, 100);
    expect(await spendStat(page, 'str')).toBe(true);
    await resolveAll(page);
    await step(page, FRAME_MS * 2);
    await page.keyboard.press('Escape');
    await step(page, FRAME_MS);
    const lines = (await read(page)).pause!.stats!;
    const strLine = lines.find((line) => line.startsWith('STR 10'))!;
    expect(strLine).toBeDefined();
    expect(strLine).toContain(' · ★ +4% damage');
    expect(strLine).toContain('knockback');
    expect(strLine).toContain('melee area');
  });

  test('AC-5: the Knight shipped lines use the new format (STR 5 line and INT / LUK lines)', async ({
    page,
  }) => {
    await open(page, '?test=1&seed=1&class=knight', true, false);
    await step(page, FRAME_MS);
    await page.keyboard.press('Escape');
    await step(page, FRAME_MS);
    const lines = (await read(page)).pause!.stats!;
    expect(lines).toContain('STR 5  +6% damage, +12% physical, +8% knockback, +8% melee area');
    expect(lines).toContain('INT 1  +0% XP, +0% durations');
    expect(lines).toContain('LUK 1  +0% pickup, +0% crit');
  });

  test('AC-5: VIT 20 gives +40 max HP from steps (VIT 19 -> 20 adds 6 + 20 (second step)) and current HP rises the same', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await setStats(page, with1('vit', 19));
    const nineteen = await read(page);
    await setStats(page, with1('vit', 20));
    const twenty = await read(page);
    expect(twenty.stats.effects.steps.vit).toBe(2);
    expect(twenty.stats.effects.maxHpAdd - nineteen.stats.effects.maxHpAdd).toBeCloseTo(26, 9);
    expect(twenty.player!.maxHp - nineteen.player!.maxHp).toBeCloseTo(26, 6);
    expect(twenty.player!.hp - nineteen.player!.hp).toBeCloseTo(26, 6);
  });

  test('AC-5: VIT 20 vs 10: steps give exactly 2 x 20 = 40 of the max HP difference beyond per-point HP', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await setStats(page, with1('vit', 20));
    const effects = (await read(page)).stats.effects;
    expect(effects.maxHpAdd).toBeCloseTo(19 * 6 + 40, 9);
  });

  test('AC-5: LUK 10 adds 2 % crit on top of 9 points (11 %), LUK 9 does not (8 %)', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await setStats(page, with1('luk', 9));
    expect((await read(page)).stats.effects.critChance).toBeCloseTo(0.08, 9);
    await setStats(page, with1('luk', 10));
    expect((await read(page)).stats.effects.critChance).toBeCloseTo(0.11, 9);
  });

  test('AC-5: DEX steps keep the 75 % cooldown cap: DEX 99 leaves Bash at 250 ms, never below', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await setStats(page, with1('dex', 99));
    const bash = (await spearState(page)).skills.find((skill) => skill.id === 'bash')!;
    expect(bash.cooldownMs).toBeCloseTo(250, 6);
  });

  test('AC-5: Wizard (no stats): effects are all 0, steps all 0, enchantBladeAdd 0', async ({
    page,
  }) => {
    await open(page, '?test=1&seed=1');
    const effects = (await read(page)).stats.effects;
    expect(effects.critChance).toBe(0);
    expect(effects.knockbackBonus).toBe(0);
    expect(effects.statusDurationBonus).toBe(0);
    expect(effects.meleeAreaBonus).toBe(0);
    expect(effects.steps).toEqual({ str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0 });
    expect(effects.enchantBladeAdd).toBe(0);
  });
});
