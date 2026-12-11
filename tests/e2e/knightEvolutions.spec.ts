import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import {
  grantXp,
  pickUpgrade,
  setInvincible,
  setNeutralStats,
  setPickup,
  setUpgradePool,
  step,
} from './helpers/runHooks';
import { spawnWithHp } from './helpers/bash';
import { setSkillOn, takeUpgrade, takeUpgradeTimes } from './helpers/loadout';
import {
  FRAME_MS,
  HUGE_HP,
  rootEnemies,
  skillState,
  spawnRooted,
  spearState,
} from './helpers/spear';

// Slice 19d (docs/slices/19d-spear-passive-evolutions.md): the seven new Knight evolutions.
// Common setup: ?test=1&seed=1&class=knight, spawning off, pickup off, invincible. Base and
// partner reach Lv 5 through setUpgradePool + grantXp + pickUpgrade; the 4th card is the evolution.

type SeparationMode = 'none' | 'arcade';

/** Opens the Knight run (quiet, invincible); `separation` adds `&sep=` when given. */
async function openKnight(page: Page, separation?: SeparationMode): Promise<void> {
  const sep = separation === undefined ? '' : `&sep=${separation}`;
  await page.goto(`/?test=1&seed=1&class=knight${sep}`);
  await page.waitForFunction(() => window.__test?.ready === true);
  await setNeutralStats(page); // slice 43: pre-slice Knight numbers
  await page.evaluate(() =>
    (window.__test as unknown as { setSpawning(on: boolean): void }).setSpawning(false),
  );
  await setPickup(page, false);
  await setInvincible(page, true);
}

/** Takes each entry five times (a new skill ends at Lv 5, a passive at Lv 5); pool restored. */
async function takeToLevel5(page: Page, ids: readonly string[]): Promise<void> {
  for (const id of ids) await takeUpgradeTimes(page, id, 5);
  await setUpgradePool(page, null);
  await step(page, 100);
}

/** Gains the next level and steps once so the overlay opens; returns the open state. */
async function openNextLevelUp(page: Page) {
  const progress = await page.evaluate(
    () => window.__test!.state() as unknown as { xp: number; xpToNext: number },
  );
  await grantXp(page, progress.xpToNext - progress.xp);
  await step(page, 100);
  const s = await spearState(page);
  expect(s.levelUp, 'level-up open').not.toBeNull();
  return s;
}

/** Opens the level-up, expects the evolution `id` as the 4th card and takes it; run resumed. */
async function pickEvolution(page: Page, id: string): Promise<void> {
  const open = await openNextLevelUp(page);
  expect(open.levelUp!.evolution).toBe(id);
  expect(open.levelUp!.choices).toHaveLength(3);
  await pickUpgrade(page, 3);
  await step(page, FRAME_MS);
}

/** The Knight with `[base, partner]` at Lv 5 and the evolution taken. Bash is off while levelling. */
async function evolved(
  page: Page,
  id: string,
  base: string,
  partner: string,
  separation?: SeparationMode,
): Promise<void> {
  await openKnight(page, separation);
  await setSkillOn(page, false, 'bash');
  await takeToLevel5(page, [base, partner]);
  await pickEvolution(page, id);
}

/** Casts happen on the first frame with an enemy in reach; this steps that one frame. */
const oneFrame = (page: Page) => step(page, FRAME_MS);

const RECIPES = [
  { id: 'clashingSpiral', base: 'pierce', partner: 'spearMastery', skill: true },
  { id: 'hundredSpears', base: 'spearBoomerang', partner: 'spearMastery', skill: true },
  { id: 'phantomThrust', base: 'pierce', partner: 'pecoPecoRide', skill: true },
  { id: 'spearDynamo', base: 'twoHandQuicken', partner: 'spearMastery', skill: false },
  { id: 'auraBlade', base: 'swordMastery', partner: 'twoHandQuicken', skill: false },
  { id: 'enchantBlade', base: 'spearMastery', partner: 'swordMastery', skill: false },
  { id: 'dragonTraining', base: 'pecoPecoRide', partner: 'spearMastery', skill: false },
] as const;

test.describe('AC-1: recipes and offers', () => {
  for (const recipe of RECIPES) {
    test(`AC-1: ${recipe.base} + ${recipe.partner} at Lv 5 offers ${recipe.id} as the 4th card; picking retires the base and keeps the partner`, async ({
      page,
    }) => {
      await openKnight(page);
      await setSkillOn(page, false, 'bash');
      await takeToLevel5(page, [recipe.base, recipe.partner]);
      const before = await spearState(page);
      expect(before.overlay).toBeNull();
      await pickEvolution(page, recipe.id);

      const s = await spearState(page);
      expect(s.evolutions).toEqual([recipe.id]);
      expect(s.levelUp).toBeNull();
      if (recipe.skill) {
        const ids = s.skills.map((skill) => skill.id);
        expect(ids).toContain(recipe.id);
        expect(ids).not.toContain(recipe.base);
        // The evolution takes the base's slot (same index as before).
        expect(ids.indexOf(recipe.id)).toBe(
          before.skills.map((skill) => skill.id).indexOf(recipe.base),
        );
        const entry = (await spearState(page)).skills.find((skill) => skill.id === recipe.id);
        expect((entry as { evolved?: boolean }).evolved).toBe(true);
      } else {
        expect(s.passives![recipe.base]).toBe(0);
      }
      // The partner stays at Lv 5 (a passive partner reads its level; a skill base is not a partner here).
      expect(s.passives![recipe.partner]).toBe(5);
    });
  }

  test('AC-1: Pierce Lv 4 with Spear Mastery Lv 5 shows no evolution card', async ({ page }) => {
    await openKnight(page);
    await setSkillOn(page, false, 'bash');
    await takeUpgradeTimes(page, 'pierce', 4);
    await takeUpgradeTimes(page, 'spearMastery', 5);
    await setUpgradePool(page, null);
    const s = await openNextLevelUp(page);
    expect(s.levelUp!.evolution).toBeNull();
  });

  test('AC-1: skipping the evolution card keeps it on offer at the next level-up', async ({
    page,
  }) => {
    await openKnight(page);
    await setSkillOn(page, false, 'bash');
    await takeToLevel5(page, ['pierce', 'spearMastery']);
    await openNextLevelUp(page);
    await pickUpgrade(page, 0);
    await step(page, FRAME_MS);
    const next = await openNextLevelUp(page);
    expect(next.levelUp!.evolution).toBe('clashingSpiral');
    expect((await spearState(page)).evolutions).toEqual([]);
  });

  test('AC-1: a retired passive base (Spear Mastery after Enchant Blade) is never offered again', async ({
    page,
  }) => {
    await evolved(page, 'enchantBlade', 'spearMastery', 'swordMastery');
    // The pool keeps Spear Mastery on purpose: it must be filtered as retired.
    await setUpgradePool(page, ['spearMastery', 'magnumBreak', 'provoke', 'endure']);
    for (let round = 0; round < 12; round++) {
      const s = await openNextLevelUp(page);
      const ids = s.levelUp!.choices.map((choice) => choice.id);
      expect(ids, `round ${round}`).not.toContain('spearMastery');
      expect(ids, `round ${round}`).not.toContain('enchantBlade');
      await pickUpgrade(page, 0);
      await step(page, FRAME_MS);
    }
    expect((await spearState(page)).passives!.spearMastery).toBe(0);
  });

  test('AC-1: a retired skill base (Pierce after Clashing Spiral) is never offered again', async ({
    page,
  }) => {
    await evolved(page, 'clashingSpiral', 'pierce', 'spearMastery');
    await setUpgradePool(page, ['pierce', 'magnumBreak', 'provoke', 'endure']);
    for (let round = 0; round < 12; round++) {
      const s = await openNextLevelUp(page);
      const ids = s.levelUp!.choices.map((choice) => choice.id);
      expect(ids, `round ${round}`).not.toContain('pierce');
      expect(ids, `round ${round}`).not.toContain('clashingSpiral');
      await pickUpgrade(page, 0);
      await step(page, FRAME_MS);
    }
    const end = await spearState(page);
    expect(end.skills.some((skill) => skill.id === 'pierce')).toBe(false);
  });

  test('AC-1: Enchant Blade owned + Pierce Lv 5 offers Clashing Spiral (an evolved Spear Mastery still partners)', async ({
    page,
  }) => {
    await evolved(page, 'enchantBlade', 'spearMastery', 'swordMastery');
    await takeUpgradeTimes(page, 'pierce', 5);
    await setUpgradePool(page, null);
    await step(page, 100);
    const s = await openNextLevelUp(page);
    expect(s.levelUp!.evolution).toBe('clashingSpiral');
  });
});

test.describe('AC-2: Clashing Spiral', () => {
  test('AC-2: stats in state(): 25.2 dmg (18 x 1.4), 1000 ms, reach 150', async ({ page }) => {
    await evolved(page, 'clashingSpiral', 'pierce', 'spearMastery');
    const spiral = await skillState(page, 'clashingSpiral');
    expect(spiral.damage).toBeCloseTo(25.2, 6);
    expect(spiral.cooldownMs).toBe(1000);
    expect(spiral.range).toBe(150);
  });

  test('AC-2: the toughest enemy in reach takes 5 hits of 25.2; the nearer weak one is not hit', async ({
    page,
  }) => {
    await evolved(page, 'clashingSpiral', 'pierce', 'spearMastery');
    await spawnRooted(page, [
      { type: 'walker', x: 60, y: 0, hp: 200 },
      { type: 'brute', x: 140, y: 0, hp: 1000 },
    ]);
    await oneFrame(page);
    const s = await spearState(page);
    expect(s.enemyList[0]!.hp).toBe(200);
    expect(s.enemyList[1]!.hp).toBeCloseTo(1000 - 5 * 25.2, 6);
    expect(s.strikes!.fired).toBe(1);
    // Five hits, each its own number.
    expect(s.feel!.damageNumbers).toBeGreaterThanOrEqual(5);
  });

  test('AC-2: the boss within 150 px is the target whatever the other HP', async ({ page }) => {
    await evolved(page, 'clashingSpiral', 'pierce', 'spearMastery');
    await spawnRooted(page, [{ type: 'brute', x: 0, y: -60, hp: 100000 }]);
    expect(await spawnWithHp(page, 'boss', 1, { x: 120, y: 0 })).toBe(1);
    await rootEnemies(page, true);
    await oneFrame(page);
    const s = await spearState(page);
    expect(s.boss!.hp).toBeCloseTo(800 - 5 * 25.2, 6);
    expect(s.enemyList[0]!.hp).toBe(100000);
  });

  test('AC-2: after the hits, enemies within 60 px of the target take 42 and are pushed 30 px away from it; one 90 px away is untouched', async ({
    page,
  }) => {
    await evolved(page, 'clashingSpiral', 'pierce', 'spearMastery');
    await spawnRooted(page, [
      { type: 'brute', x: 100, y: 0, hp: 1000 },
      { type: 'walker', x: 100, y: 40, hp: 200 },
      { type: 'walker', x: 100, y: -90, hp: 200 },
    ]);
    await oneFrame(page);
    await step(page, 300);
    const s = await spearState(page);
    expect(s.enemyList[0]!.hp).toBeCloseTo(1000 - 5 * 25.2, 6);
    expect(s.enemyList[1]!.hp).toBeCloseTo(200 - 42, 6);
    // Pushed 30 px straight away from the brute's cast-time position (100, 0): y 40 -> 70.
    expect(s.enemyList[1]!.x).toBeCloseTo(100, 0);
    expect(s.enemyList[1]!.y).toBeCloseTo(70, 0);
    expect(s.enemyList[2]!.hp).toBe(200);
    expect(s.enemyList[2]!.y).toBeCloseTo(-90, 0);
  });

  test('AC-2: the burst reaches an enemy whose edge is within 60 px (a 14 px walker at 70 px centre distance)', async ({
    page,
  }) => {
    await evolved(page, 'clashingSpiral', 'pierce', 'spearMastery');
    await spawnRooted(page, [
      { type: 'brute', x: 100, y: 0, hp: 1000 },
      { type: 'walker', x: 100, y: 70, hp: 200 },
    ]);
    await oneFrame(page);
    expect((await spearState(page)).enemyList[1]!.hp).toBeCloseTo(200 - 42, 6);
  });

  test('AC-2: the burst fires even if the target dies on an earlier hit', async ({ page }) => {
    await evolved(page, 'clashingSpiral', 'pierce', 'spearMastery');
    // The target has the most HP of the pair but dies after 2 hits (25.2 x 2 = 50.4 > 40).
    await spawnRooted(page, [
      { type: 'walker', x: 100, y: 0, hp: 40 },
      { type: 'walker', x: 100, y: 40, hp: 30 },
    ]);
    await oneFrame(page);
    const s = await spearState(page);
    expect(s.kills).toBeGreaterThanOrEqual(1);
    // The neighbour (30 HP) takes the 42 burst and dies as well.
    expect(s.kills).toBe(2);
  });

  test('AC-2: nothing within 150 px starts no cast and the cooldown stays ready', async ({
    page,
  }) => {
    await evolved(page, 'clashingSpiral', 'pierce', 'spearMastery');
    await spawnRooted(page, [{ type: 'walker', x: 300, y: 0, hp: 200 }]);
    await step(page, 1500);
    expect((await spearState(page)).strikes!.fired).toBe(0);
    await spawnRooted(page, [{ type: 'walker', x: 100, y: 0, hp: 200 }]);
    await oneFrame(page);
    expect((await spearState(page)).strikes!.fired).toBe(1);
  });

  test('AC-2: it fires every 1000 ms', async ({ page }) => {
    await evolved(page, 'clashingSpiral', 'pierce', 'spearMastery');
    await spawnRooted(page, [{ type: 'brute', x: 100, y: 0, hp: HUGE_HP }]);
    await oneFrame(page);
    expect((await spearState(page)).strikes!.fired).toBe(1);
    await step(page, 900);
    expect((await spearState(page)).strikes!.fired).toBe(1);
    await step(page, 150);
    expect((await spearState(page)).strikes!.fired).toBe(2);
  });

  test('AC-6: five casts allocate no new pool objects (pool sizes unchanged)', async ({ page }) => {
    await evolved(page, 'clashingSpiral', 'pierce', 'spearMastery');
    await spawnRooted(page, [{ type: 'brute', x: 100, y: 0, hp: HUGE_HP }]);
    const before = (await spearState(page)).pools.map((pool) => `${pool.name}:${pool.total}`);
    for (let cast = 0; cast < 5; cast++) await step(page, 1000);
    const after = await spearState(page);
    expect(after.strikes!.fired).toBeGreaterThanOrEqual(5);
    expect(after.pools.map((pool) => `${pool.name}:${pool.total}`)).toEqual(before);
  });
});

// Moved from Pierce (slice 42b): the hits-by-size strike mechanism and the same-frame damage
// number stacking now run through Clashing Spiral (5 hits on every size).
interface FeelWithYs {
  damageNumbers: number;
  damageNumberYs: number[];
}
const feelOf = (page: Page): Promise<FeelWithYs> =>
  page.evaluate(() => (window.__test!.state() as unknown as { feel: FeelWithYs }).feel);

test.describe('AC-2: Clashing Spiral hits by size (mechanism formerly on Pierce)', () => {
  test('AC-2: a walker (small), a brute (medium) and the boss (large) each take 5 hits of 25.2', async ({
    page,
  }) => {
    for (const [type, hp] of [
      ['walker', 1000],
      ['brute', 1000],
    ] as const) {
      await evolved(page, 'clashingSpiral', 'pierce', 'spearMastery');
      await spawnRooted(page, [{ type, x: 100, y: 0, hp }]);
      await oneFrame(page);
      expect((await spearState(page)).enemyList[0]!.hp, type).toBeCloseTo(hp - 5 * 25.2, 6);
    }
    await evolved(page, 'clashingSpiral', 'pierce', 'spearMastery');
    expect(await spawnWithHp(page, 'boss', 1, { x: 100, y: 0 })).toBe(1);
    await rootEnemies(page, true);
    await oneFrame(page);
    expect((await spearState(page)).boss!.hp).toBeCloseTo(800 - 5 * 25.2, 6);
  });

  test('AC-2: if the first hit kills the target the remaining hits are dropped: one kill', async ({
    page,
  }) => {
    await evolved(page, 'clashingSpiral', 'pierce', 'spearMastery');
    await spawnRooted(page, [{ type: 'brute', x: 100, y: 0, hp: 5 }]);
    await oneFrame(page);
    const s = await spearState(page);
    expect(s.kills).toBe(1);
    expect(s.enemyList).toHaveLength(0);
    expect(s.feel!.damageNumbers).toBe(1);
  });

  test('AC-2: multi-hit numbers stagger: the 5 hits on a brute start at least 8 px apart, each higher than the last', async ({
    page,
  }) => {
    await evolved(page, 'clashingSpiral', 'pierce', 'spearMastery');
    await spawnRooted(page, [{ type: 'brute', x: 100, y: 0, hp: HUGE_HP }]);
    await oneFrame(page);
    const feel = await feelOf(page);
    expect(feel.damageNumbers).toBeGreaterThanOrEqual(5);
    const ys = feel.damageNumberYs.slice(0, 5);
    for (let i = 1; i < ys.length; i++) {
      expect(ys[i - 1]! - ys[i]!, `number ${i}`).toBeGreaterThanOrEqual(8);
    }
  });
});

test.describe('AC-3: Hundred Spears', () => {
  test('AC-3: stats in state(): 9.8 dmg (7 x 1.4), 1600 ms, reach 200', async ({ page }) => {
    await evolved(page, 'hundredSpears', 'spearBoomerang', 'spearMastery');
    const skill = await skillState(page, 'hundredSpears');
    expect(skill.damage).toBeCloseTo(9.8, 6);
    expect(skill.cooldownMs).toBe(1600);
    expect(skill.range).toBe(200);
  });

  test('AC-3: one cast lands 10 hits of 9.8 on the target; a neighbour within 50 px takes one hit of 49; one 70 px away takes none', async ({
    page,
  }) => {
    await evolved(page, 'hundredSpears', 'spearBoomerang', 'spearMastery');
    await spawnRooted(page, [
      { type: 'walker', x: 150, y: 0, hp: HUGE_HP },
      { type: 'walker', x: 150, y: 55, hp: 200 },
      { type: 'walker', x: 150, y: -70, hp: 200 },
    ]);
    await oneFrame(page);
    const s = await spearState(page);
    expect(HUGE_HP - s.enemyList[0]!.hp).toBeCloseTo(98, 6);
    expect(s.enemyList[1]!.hp).toBeCloseTo(200 - 49, 6);
    expect(s.enemyList[1]!.x).toBeCloseTo(150, 0);
    expect(s.enemyList[1]!.y).toBeCloseTo(55, 0);
    expect(s.enemyList[2]!.hp).toBe(200);
  });

  test('AC-3: the splash pushes nothing and does not stall: an unrooted splashed walker keeps chasing', async ({
    page,
  }) => {
    await evolved(page, 'hundredSpears', 'spearBoomerang', 'spearMastery');
    await spawnRooted(page, [{ type: 'walker', x: 150, y: 0, hp: HUGE_HP }]);
    // Spawned after the rooting: this walker is free to chase.
    expect(await spawnWithHp(page, 'walker', 1, { x: 150, y: 55 }, 200)).toBe(1);
    await oneFrame(page);
    const afterCast = (await spearState(page)).enemyList[1]!;
    expect(afterCast.hp).toBeCloseTo(200 - 49, 6);
    await step(page, 300);
    const later = (await spearState(page)).enemyList[1]!;
    const nearer = Math.hypot(afterCast.x, afterCast.y) - Math.hypot(later.x, later.y);
    // Walker speed 70 px/s: about 21 px in 300 ms; a 150 ms stall would leave about 10 px.
    expect(nearer).toBeGreaterThan(15);
  });

  test('AC-3: the boss within 200 px is the target even with a nearer enemy', async ({ page }) => {
    await evolved(page, 'hundredSpears', 'spearBoomerang', 'spearMastery');
    await spawnRooted(page, [{ type: 'walker', x: 0, y: -60, hp: HUGE_HP }]);
    expect(await spawnWithHp(page, 'boss', 1, { x: 180, y: 0 })).toBe(1);
    await rootEnemies(page, true);
    await oneFrame(page);
    const s = await spearState(page);
    expect(s.boss!.hp).toBeCloseTo(800 - 98, 6);
    expect(s.enemyList[0]!.hp).toBe(HUGE_HP);
  });

  test('AC-3: nothing within 200 px starts no cast', async ({ page }) => {
    await evolved(page, 'hundredSpears', 'spearBoomerang', 'spearMastery');
    await spawnRooted(page, [{ type: 'walker', x: 260, y: 0, hp: 200 }]);
    await step(page, 2000);
    expect((await spearState(page)).strikes!.fired).toBe(0);
  });

  test('AC-3: with seed 1, 20 casts throw at least one free spear that flies and hits; at most 8 are ever in the air', async ({
    page,
  }) => {
    await evolved(page, 'hundredSpears', 'spearBoomerang', 'spearMastery');
    await spawnRooted(page, [{ type: 'walker', x: 150, y: 0, hp: HUGE_HP }]);
    const result = await page.evaluate(() => {
      const api = window.__test!;
      type S = {
        strikes: { fired: number; freeThrows: number };
        bounces: { thrown: number; hits: number; active: number };
      };
      let maxActive = 0;
      let state = api.state() as unknown as S;
      for (let frame = 0; frame < 3000 && state.strikes.fired < 20; frame++) {
        api.step(17);
        state = api.state() as unknown as S;
        maxActive = Math.max(maxActive, state.bounces.active);
      }
      // One more second so the last spears can land.
      for (let frame = 0; frame < 60; frame++) api.step(17);
      state = api.state() as unknown as S;
      return { ...state, maxActive };
    });
    expect(result.strikes.fired).toBeGreaterThanOrEqual(20);
    expect(result.strikes.freeThrows).toBeGreaterThan(0);
    // Roughly 10 % of 200 stabs: far below "every stab".
    expect(result.strikes.freeThrows).toBeLessThan(80);
    expect(result.bounces.thrown).toBeGreaterThanOrEqual(result.strikes.freeThrows);
    expect(result.bounces.hits).toBeGreaterThan(0);
    expect(result.maxActive).toBeLessThanOrEqual(8);
  });

  test('AC-3: it is deterministic: two seeded runs give the same free throw count', async ({
    page,
  }) => {
    // Two full seeded setups (page load plus levelling) in one test: slow under suite load.
    test.slow();
    const count = async (): Promise<number> => {
      await evolved(page, 'hundredSpears', 'spearBoomerang', 'spearMastery');
      await spawnRooted(page, [{ type: 'walker', x: 150, y: 0, hp: HUGE_HP }]);
      return page.evaluate(() => {
        const api = window.__test!;
        type S = { strikes: { fired: number; freeThrows: number } };
        let state = api.state() as unknown as S;
        for (let frame = 0; frame < 3000 && state.strikes.fired < 6; frame++) {
          api.step(17);
          state = api.state() as unknown as S;
        }
        return state.strikes.freeThrows;
      });
    };
    expect(await count()).toBe(await count());
  });
});

test.describe('AC-5 (slice 42b): Phantom Thrust grows from Pierce + Peco Peco Ride', () => {
  test('AC-5: Pierce L5 + Peco Peco Ride L5 offers Phantom Thrust as the 4th card; picking it puts it in Pierce slot', async ({
    page,
  }) => {
    await openKnight(page);
    await setSkillOn(page, false, 'bash');
    await takeToLevel5(page, ['pierce', 'pecoPecoRide']);
    const before = await spearState(page);
    const open = await openNextLevelUp(page);
    expect(open.levelUp!.evolution).toBe('phantomThrust');
    expect(open.levelUp!.choices).toHaveLength(3);
    await pickUpgrade(page, 3);
    await step(page, FRAME_MS);
    const after = await spearState(page);
    const beforeIds = before.skills.map((skill) => skill.id);
    const afterIds = after.skills.map((skill) => skill.id);
    expect(afterIds).not.toContain('pierce');
    expect(afterIds.indexOf('phantomThrust')).toBe(beforeIds.indexOf('pierce'));
    expect(after.evolutions).toEqual(['phantomThrust']);
  });

  test('AC-5: Pierce L4 with Peco Peco Ride L5 shows no evolution card', async ({ page }) => {
    await openKnight(page);
    await setSkillOn(page, false, 'bash');
    await takeUpgradeTimes(page, 'pierce', 4);
    await takeUpgradeTimes(page, 'pecoPecoRide', 5);
    await setUpgradePool(page, null);
    expect((await openNextLevelUp(page)).levelUp!.evolution).toBeNull();
  });

  test('AC-5: with Spear Mastery L5 also owned, skipping the 4th card rotates the ready recipes: Clashing Spiral and Phantom Thrust both appear within 3 level-ups', async ({
    page,
  }) => {
    await openKnight(page);
    await setSkillOn(page, false, 'bash');
    await takeToLevel5(page, ['pierce', 'pecoPecoRide', 'spearMastery']);
    // Dragon Training (Peco Peco Ride + Spear Mastery) is ready too.
    const ready = ['clashingSpiral', 'phantomThrust', 'dragonTraining'];
    const seen: (string | null)[] = [];
    for (let round = 0; round < 3; round++) {
      seen.push((await openNextLevelUp(page)).levelUp!.evolution);
      await pickUpgrade(page, 0); // skip the evolution
      await step(page, FRAME_MS);
    }
    for (const id of seen) expect(ready).toContain(id);
    for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);
    expect(seen).toContain('clashingSpiral');
    expect(seen).toContain('phantomThrust');
  });

  test('AC-4: the level-up cards with Pierce and Peco Peco Ride at Lv 5 never name Spear Stab', async ({
    page,
  }) => {
    await openKnight(page);
    await setSkillOn(page, false, 'bash');
    await takeToLevel5(page, ['pierce', 'pecoPecoRide']);
    const open = await openNextLevelUp(page);
    expect(open.levelUp!.choices.map((choice) => choice.id)).not.toContain('spearStab');
  });

  test('AC-5: a rooted walker (HP 200) at 150 px takes one cast of 42 (3 x 14) and ends 30 px (+-4) from the player', async ({
    page,
  }) => {
    await evolved(page, 'phantomThrust', 'pierce', 'pecoPecoRide');
    await spawnRooted(page, [{ type: 'walker', x: 150, y: 0, hp: 200 }]);
    await oneFrame(page);
    await step(page, 400);
    const s = await spearState(page);
    expect(s.lines!.fired).toBe(1);
    const walker = s.enemyList[0]!;
    expect(200 - walker.hp).toBeCloseTo(42, 6);
    const distance = Math.hypot(walker.x - s.player!.x, walker.y - s.player!.y);
    expect(
      Math.abs(distance - 30),
      `distance ${distance} at ${walker.x},${walker.y} player ${s.player!.x},${s.player!.y}`,
    ).toBeLessThanOrEqual(4);
  });
});

test.describe('AC-5 (slice 42b): Phantom Thrust pulls an enemy another skill is pushing', () => {
  test('AC-5: a walker being knocked back sideways by something else is still pulled by the first thrust (it moves toward the player within 50 ms and ends at 30 px along the line)', async ({
    page,
  }) => {
    await evolved(page, 'phantomThrust', 'pierce', 'pecoPecoRide');
    await spawnRooted(page, [{ type: 'walker', x: 150, y: 0, hp: HUGE_HP }]);
    // An outside knockback from above (source at (150, -100)) pushes the walker down, not along the thrust.
    await page.evaluate(() =>
      (
        window.__test as unknown as {
          applyStatus(
            t: number,
            s: string,
            o: { distance: number; sourceX: number; sourceY: number },
          ): number;
        }
      ).applyStatus(0, 'knockback', { distance: 30, sourceX: 150, sourceY: -100 }),
    );
    await oneFrame(page);
    // 50 ms after the cast only thrust 1 (at 0 ms) has landed: the pull must come from it. The outside
    // push is straight down (x unchanged), so any x movement toward the player is the pull.
    await step(page, 50);
    const early = (await spearState(page)).enemyList[0]!;
    expect(HUGE_HP - early.hp).toBeCloseTo(14, 6);
    expect(early.x, `at 50 ms: ${early.x},${early.y}`).toBeLessThan(145);
    await step(page, 350);
    const s = await spearState(page);
    expect(s.lines!.fired).toBe(1);
    const walker = s.enemyList[0]!;
    expect(HUGE_HP - walker.hp).toBeCloseTo(42, 6);
    expect(walker.x).toBeLessThanOrEqual(34);
  });
});

for (const mode of ['none', 'arcade'] as const) {
  test.describe(`AC-4: Phantom Thrust (separation ${mode})`, () => {
    const player = { x: 0, y: 0 };

    test('AC-5: stats in state(): 338 px long (260 x 1.3), 40 wide, 14 dmg, 1000 ms, 3 thrusts', async ({
      page,
    }) => {
      await evolved(page, 'phantomThrust', 'pierce', 'pecoPecoRide', mode);
      const thrust = await skillState(page, 'phantomThrust');
      expect(thrust.range).toBeCloseTo(338, 6);
      expect(thrust.area).toBe(40);
      expect(thrust.damage).toBeCloseTo(14, 6);
      expect(thrust.cooldownMs).toBe(1000);
      expect(thrust.count).toBe(3);
    });

    test('AC-5: two lines hit the nearest and second nearest 3 times each (42) and pull each along its own line to within 45 px of the player; the third out of range is untouched', async ({
      page,
    }) => {
      await evolved(page, 'phantomThrust', 'pierce', 'pecoPecoRide', mode);
      await spawnRooted(page, [
        { type: 'walker', x: 220, y: 0, hp: HUGE_HP },
        { type: 'walker', x: 0, y: -260, hp: HUGE_HP },
        { type: 'walker', x: -400, y: 0, hp: HUGE_HP },
      ]);
      await oneFrame(page);
      await step(page, 300);
      const s = await spearState(page);
      const [a, b, c] = s.enemyList;
      expect(HUGE_HP - a!.hp).toBeCloseTo(42, 6);
      expect(HUGE_HP - b!.hp).toBeCloseTo(42, 6);
      expect(c!.hp).toBe(HUGE_HP);
      expect(Math.hypot(a!.x - player.x, a!.y - player.y)).toBeLessThanOrEqual(45);
      expect(Math.hypot(b!.x - player.x, b!.y - player.y)).toBeLessThanOrEqual(45);
      // Sideways offset from each thrust line is unchanged.
      expect(Math.abs(a!.y)).toBeLessThanOrEqual(5);
      expect(Math.abs(b!.x)).toBeLessThanOrEqual(5);
      expect(a!.x).toBeGreaterThan(0);
      expect(b!.y).toBeLessThan(0);
      expect(c!.x).toBeCloseTo(-400, 0);
      expect(c!.y).toBeCloseTo(0, 0);
      expect(s.lines!.fired).toBe(1);
    });

    test('AC-4: a third enemy inside the line width (15 px off, 300 px out) is hit and pulled parallel to the thrust', async ({
      page,
    }) => {
      await evolved(page, 'phantomThrust', 'pierce', 'pecoPecoRide', mode);
      await spawnRooted(page, [
        { type: 'walker', x: 220, y: 0, hp: HUGE_HP },
        { type: 'walker', x: 0, y: -260, hp: HUGE_HP },
        { type: 'walker', x: 300, y: 15, hp: HUGE_HP },
      ]);
      await oneFrame(page);
      // Mid-pull (only thrust 1 has landed at 50 ms; thrusts come at 0 / 60 / 120 ms): parallel to the thrust.
      await step(page, 50);
      const mid = (await spearState(page)).enemyList[2]!;
      expect(HUGE_HP - mid.hp).toBeCloseTo(14, 6);
      expect(Math.abs(mid.y - 15)).toBeLessThanOrEqual(1);
      expect(mid.x).toBeLessThan(300);
      await step(page, 250);
      const end = (await spearState(page)).enemyList[2]!;
      expect(HUGE_HP - end.hp).toBeCloseTo(42, 6);
      expect(end.x).toBeLessThan(120);
    });

    test('AC-4: an enemy at 20 px is hit but not pushed outward', async ({ page }) => {
      await evolved(page, 'phantomThrust', 'pierce', 'pecoPecoRide', mode);
      await spawnRooted(page, [{ type: 'walker', x: 20, y: 0, hp: HUGE_HP }]);
      await oneFrame(page);
      await step(page, 300);
      const w = (await spearState(page)).enemyList[0]!;
      expect(HUGE_HP - w.hp).toBeCloseTo(42, 6);
      expect(w.x).toBeLessThanOrEqual(22);
      expect(w.x).toBeGreaterThanOrEqual(0);
    });

    test('AC-4: a boss on the line is pulled by its knockback scale: it moves inward but less than to 30 px', async ({
      page,
    }) => {
      await evolved(page, 'phantomThrust', 'pierce', 'pecoPecoRide', mode);
      expect(await spawnWithHp(page, 'boss', 1, { x: 200, y: 0 }, 100000)).toBe(1);
      await rootEnemies(page, true);
      await oneFrame(page);
      await step(page, 300);
      const s = await spearState(page);
      expect(s.boss!.x).toBeLessThan(200);
      expect(s.boss!.x).toBeGreaterThan(30);
    });

    test('AC-4: nothing within 338 px starts no cast', async ({ page }) => {
      await evolved(page, 'phantomThrust', 'pierce', 'pecoPecoRide', mode);
      await spawnRooted(page, [{ type: 'walker', x: 400, y: 0, hp: 200 }]);
      await step(page, 1500);
      expect((await spearState(page)).lines!.fired).toBe(0);
    });

    test('AC-5: it fires every 1000 ms', async ({ page }) => {
      await evolved(page, 'phantomThrust', 'pierce', 'pecoPecoRide', mode);
      await spawnRooted(page, [{ type: 'walker', x: 20, y: 0, hp: HUGE_HP }]);
      await oneFrame(page);
      expect((await spearState(page)).lines!.fired).toBe(1);
      await step(page, 900);
      expect((await spearState(page)).lines!.fired).toBe(1);
      await step(page, 150);
      expect((await spearState(page)).lines!.fired).toBe(2);
    });
  });
}

test.describe('AC-5: passive evolutions in state()', () => {
  /** Knight with Bash L1 and Pierce L1 (Bash on, no enemies) plus the two recipe entries at Lv 5, evolution taken. */
  async function passiveRun(page: Page, id: string, base: string, partner: string): Promise<void> {
    await openKnight(page);
    await takeUpgrade(page, 'pierce');
    await takeToLevel5(page, [base, partner]);
    await pickEvolution(page, id);
  }

  test('AC-5: Spear Dynamo: Bash 23 dmg / 650 ms; Pierce 10.85 dmg / 1080 ms', async ({ page }) => {
    await passiveRun(page, 'spearDynamo', 'twoHandQuicken', 'spearMastery');
    const bash = await skillState(page, 'bash');
    const stab = await skillState(page, 'pierce');
    expect(bash.damage).toBeCloseTo(23, 6);
    expect(bash.cooldownMs).toBeCloseTo(650, 6);
    expect(stab.damage).toBeCloseTo(10.85, 6);
    expect(stab.cooldownMs).toBeCloseTo(1080, 6);
  });

  test('AC-5: Aura Blade: Bash 41.25 dmg / 750 ms; Pierce unchanged (7)', async ({ page }) => {
    await passiveRun(page, 'auraBlade', 'swordMastery', 'twoHandQuicken');
    const bash = await skillState(page, 'bash');
    const stab = await skillState(page, 'pierce');
    expect(bash.damage).toBeCloseTo(41.25, 6);
    expect(bash.cooldownMs).toBeCloseTo(750, 6);
    expect(stab.damage).toBeCloseTo(7, 6);
  });

  test('AC-5: Enchant Blade: Bash 37.2; Pierce 17.05', async ({ page }) => {
    await passiveRun(page, 'enchantBlade', 'spearMastery', 'swordMastery');
    const bash = await skillState(page, 'bash');
    const stab = await skillState(page, 'pierce');
    expect(bash.damage).toBeCloseTo(37.2, 6);
    expect(stab.damage).toBeCloseTo(17.05, 6);
  });

  test('AC-5: Dragon Training: speed 217.5 px/s; Pierce 240 px long and 10.85 dmg', async ({
    page,
  }) => {
    await passiveRun(page, 'dragonTraining', 'pecoPecoRide', 'spearMastery');
    const s = await spearState(page);
    expect(s.player!.speed).toBeCloseTo(217.5, 6);
    const stab = await skillState(page, 'pierce');
    expect(stab.range).toBeCloseTo(240, 6);
    expect(stab.damage).toBeCloseTo(10.85, 6);
  });

  test('AC-5: the passive base reads level 0 in state().passives but its effect is kept', async ({
    page,
  }) => {
    await passiveRun(page, 'auraBlade', 'swordMastery', 'twoHandQuicken');
    const s = await spearState(page);
    expect(s.passives!.swordMastery).toBe(0);
    expect(s.passives!.twoHandQuicken).toBe(5);
    expect(s.evolutions).toEqual(['auraBlade']);
  });
});

test.describe('AC-6: determinism', () => {
  test('AC-6: the same seeded run offers the same cards twice (no stray RNG draws before the evolutions)', async ({
    page,
  }) => {
    const cards = async (): Promise<string[]> => {
      await openKnight(page);
      await setSkillOn(page, false, 'bash');
      await takeUpgrade(page, 'pierce');
      await setUpgradePool(page, null);
      const s = await openNextLevelUp(page);
      return s.levelUp!.choices.map((choice) => choice.id);
    };
    expect(await cards()).toEqual(await cards());
  });
});

// Slice 19e AC-1 (docs/slices/19e-union-frenzy-ignition-death-bound.md): Ignition Break, the Frenzy
// union and Death Bound. Same setup as above.

const RECIPES_19E = [
  { id: 'ignitionBreak', base: 'magnumBreak', partner: 'counterAttack', union: false },
  { id: 'frenzy', base: 'provoke', partner: 'endure', union: true },
  { id: 'deathBound', base: 'counterAttack', partner: 'hpRecovery', union: false },
] as const;

const hitWindowMs = (page: Page) =>
  page.evaluate(
    () => (window.__test!.state() as unknown as { invulnerabilityMs: number }).invulnerabilityMs,
  );

test.describe('AC-1 (slice 19e): the three new recipes', () => {
  for (const recipe of RECIPES_19E) {
    test(`AC-1: ${recipe.base} + ${recipe.partner} at Lv 5 offers ${recipe.id} as the 4th card; picking it puts it in evolutions and takes the base slot`, async ({
      page,
    }) => {
      await openKnight(page);
      await setSkillOn(page, false, 'bash');
      await takeToLevel5(page, [recipe.base, recipe.partner]);
      const before = await spearState(page);
      const open = await openNextLevelUp(page);
      expect(open.levelUp!.evolution).toBe(recipe.id);
      expect(open.levelUp!.choices).toHaveLength(3);
      await pickUpgrade(page, 3);
      await step(page, FRAME_MS);

      const s = await spearState(page);
      expect(s.evolutions).toEqual([recipe.id]);
      expect(s.levelUp).toBeNull();
      const beforeIds = before.skills.map((skill) => skill.id);
      const afterIds = s.skills.map((skill) => skill.id);
      expect(afterIds).toContain(recipe.id);
      expect(afterIds).not.toContain(recipe.base);
      // Both bases are before their partners in these runs, so the evolution sits at the base's index.
      expect(afterIds.indexOf(recipe.id)).toBe(beforeIds.indexOf(recipe.base));
      const entry = s.skills.find((skill) => skill.id === recipe.id) as { evolved?: boolean };
      expect(entry.evolved).toBe(true);
      if (recipe.union) {
        expect(afterIds).not.toContain(recipe.partner);
        expect(afterIds).toHaveLength(beforeIds.length - 1);
      }
    });
  }

  test('AC-1: Ignition Break (non-union) keeps Counter Attack Lv 5 as a skill; Death Bound keeps Hp Recovery Lv 5', async ({
    page,
  }) => {
    await evolved(page, 'ignitionBreak', 'magnumBreak', 'counterAttack');
    const ignition = await spearState(page);
    expect(ignition.skills.find((skill) => skill.id === 'counterAttack')!.level).toBe(5);

    await evolved(page, 'deathBound', 'counterAttack', 'hpRecovery');
    const bound = await spearState(page);
    expect(bound.passives!.hpRecovery).toBe(5);
  });

  test('AC-1: after Frenzy, Provoke and Endure are gone from skills and never offered again over 20 level-ups; Frenzy is not offered twice', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await evolved(page, 'frenzy', 'provoke', 'endure');
    for (let levelUp = 0; levelUp < 20; levelUp++) {
      const open = await openNextLevelUp(page);
      const ids = open.levelUp!.choices.map((choice) => choice.id);
      expect(ids, `level-up ${levelUp}`).not.toContain('provoke');
      expect(ids, `level-up ${levelUp}`).not.toContain('endure');
      expect(ids, `level-up ${levelUp}`).not.toContain('frenzy');
      expect(open.levelUp!.evolution, `level-up ${levelUp}`).not.toBe('frenzy');
      await pickUpgrade(page, 0);
      await step(page, FRAME_MS);
    }
    const skills = (await spearState(page)).skills.map((skill) => skill.id);
    expect(skills).not.toContain('provoke');
    expect(skills).not.toContain('endure');
  });

  test("AC-1: the player's hit window keeps Endure L5's +200 ms after the union (700 ms)", async ({
    page,
  }) => {
    await openKnight(page);
    await setSkillOn(page, false, 'bash');
    await takeToLevel5(page, ['provoke', 'endure']);
    expect(await hitWindowMs(page)).toBe(700);
    await pickEvolution(page, 'frenzy');
    expect(await hitWindowMs(page)).toBe(700);
  });

  test('AC-1: an Endure below Lv 5 grants no hit window bonus, and the union with Provoke Lv 5 cannot be offered', async ({
    page,
  }) => {
    await openKnight(page);
    await setSkillOn(page, false, 'bash');
    await takeUpgradeTimes(page, 'provoke', 5);
    await takeUpgradeTimes(page, 'endure', 4);
    await setUpgradePool(page, null);
    const open = await openNextLevelUp(page);
    expect(open.levelUp!.evolution).toBeNull();
    expect(await hitWindowMs(page)).toBe(500);
  });

  test('AC-1: with one of the pair at Lv 4 there is no 4th card (Counter Attack Lv 4 + Magnum Break Lv 5)', async ({
    page,
  }) => {
    await openKnight(page);
    await setSkillOn(page, false, 'bash');
    await takeUpgradeTimes(page, 'magnumBreak', 5);
    await takeUpgradeTimes(page, 'counterAttack', 4);
    await setUpgradePool(page, null);
    const open = await openNextLevelUp(page);
    expect(open.levelUp!.evolution).toBeNull();
  });
});

// Slice 19f (docs/slices/19f-dragon-breath-wind-cutter-storm-blast.md) AC-1 and AC-2.
const RECIPES_19F = [
  { id: 'dragonBreath', base: 'brandishSpear', partner: 'pecoPecoRide' },
  { id: 'windCutter', base: 'bowlingBash', partner: 'twoHandQuicken' },
  { id: 'stormBlast', base: 'bowlingBash', partner: 'swordMastery' },
] as const;

test.describe('AC-1 (19f): Dragon Breath, Wind Cutter, Storm Blast are offered and taken', () => {
  for (const recipe of RECIPES_19F) {
    test(`AC-1: ${recipe.base} + ${recipe.partner} at Lv 5 offers ${recipe.id} as the 4th card; picking puts it in the base's slot and retires the base`, async ({
      page,
    }) => {
      await openKnight(page);
      await setSkillOn(page, false, 'bash');
      await takeToLevel5(page, [recipe.base, recipe.partner]);
      const before = await spearState(page);
      await pickEvolution(page, recipe.id);

      const s = await spearState(page);
      expect(s.evolutions).toEqual([recipe.id]);
      const ids = s.skills.map((skill) => skill.id);
      expect(ids).toContain(recipe.id);
      expect(ids).not.toContain(recipe.base);
      expect(ids.indexOf(recipe.id)).toBe(
        before.skills.map((skill) => skill.id).indexOf(recipe.base),
      );
      expect(s.passives![recipe.partner]).toBe(5);

      // The base is never offered again, and the evolution is not a card (20 level-ups).
      await setUpgradePool(page, [recipe.base, 'magnumBreak', 'provoke', 'endure']);
      for (let round = 0; round < 20; round++) {
        const open = await openNextLevelUp(page);
        const offered = open.levelUp!.choices.map((choice) => choice.id);
        expect(offered, `round ${round}`).not.toContain(recipe.base);
        expect(offered, `round ${round}`).not.toContain(recipe.id);
        await pickUpgrade(page, 0);
        await step(page, FRAME_MS);
      }
    });
  }
});

test.describe('AC-2: two roads from Bowling Bash, and skipping', () => {
  /**
   * Bowling Bash, Sword Mastery then Two-Hand Quicken at Lv 5 (that order: levelling past a ready
   * Wind Cutter would skip it and rotate the card order). Sword Mastery + Two-Hand Quicken is
   * also the Aura Blade recipe (data order: before Wind Cutter), so Aura Blade is taken first; it
   * retires Sword Mastery, which still counts as the Storm Blast partner (evolved entry = original).
   */
  async function openTwoRoads(page: Page): Promise<void> {
    await openKnight(page);
    await setSkillOn(page, false, 'bash');
    await takeToLevel5(page, ['bowlingBash', 'swordMastery', 'twoHandQuicken']);
    await pickEvolution(page, 'auraBlade');
  }

  test('AC-2: the 4th card is Wind Cutter; a normal card instead shows Storm Blast next; skipping that shows Wind Cutter again', async ({
    page,
  }) => {
    await openTwoRoads(page);
    const first = await openNextLevelUp(page);
    expect(first.levelUp!.evolution).toBe('windCutter');
    await pickUpgrade(page, 0);
    await step(page, FRAME_MS);

    const second = await openNextLevelUp(page);
    expect(second.levelUp!.evolution).toBe('stormBlast');
    await pickUpgrade(page, 0);
    await step(page, FRAME_MS);

    const third = await openNextLevelUp(page);
    expect(third.levelUp!.evolution).toBe('windCutter');
    expect((await spearState(page)).evolutions).toEqual(['auraBlade']);
  });

  test('AC-2: picking Storm Blast retires Bowling Bash; Wind Cutter is never offered (20 level-ups)', async ({
    page,
  }) => {
    await openTwoRoads(page);
    await openNextLevelUp(page);
    await pickUpgrade(page, 0); // skip Wind Cutter
    await step(page, FRAME_MS);
    const second = await openNextLevelUp(page);
    expect(second.levelUp!.evolution).toBe('stormBlast');
    await pickUpgrade(page, 3);
    await step(page, FRAME_MS);
    const s = await spearState(page);
    expect(s.evolutions).toEqual(['auraBlade', 'stormBlast']);
    expect(s.skills.map((skill) => skill.id)).not.toContain('bowlingBash');
    for (let round = 0; round < 20; round++) {
      const open = await openNextLevelUp(page);
      expect(open.levelUp!.evolution, `round ${round}`).toBeNull();
      expect(open.levelUp!.choices.map((choice) => choice.id)).not.toContain('windCutter');
      await pickUpgrade(page, 0);
      await step(page, FRAME_MS);
    }
  });

  test('AC-2: picking Wind Cutter retires Bowling Bash; Storm Blast is never offered (20 level-ups)', async ({
    page,
  }) => {
    await openTwoRoads(page);
    const open = await openNextLevelUp(page);
    expect(open.levelUp!.evolution).toBe('windCutter');
    await pickUpgrade(page, 3);
    await step(page, FRAME_MS);
    const s = await spearState(page);
    expect(s.evolutions).toEqual(['auraBlade', 'windCutter']);
    expect(s.skills.map((skill) => skill.id)).not.toContain('bowlingBash');
    for (let round = 0; round < 20; round++) {
      const next = await openNextLevelUp(page);
      expect(next.levelUp!.evolution, `round ${round}`).toBeNull();
      expect(next.levelUp!.choices.map((choice) => choice.id)).not.toContain('stormBlast');
      await pickUpgrade(page, 0);
      await step(page, FRAME_MS);
    }
  });

  test('AC-2: with one ready recipe, skipping shows it again (Wind Cutter only)', async ({
    page,
  }) => {
    await openKnight(page);
    await setSkillOn(page, false, 'bash');
    await takeToLevel5(page, ['bowlingBash', 'twoHandQuicken']);
    const first = await openNextLevelUp(page);
    expect(first.levelUp!.evolution).toBe('windCutter');
    await pickUpgrade(page, 0);
    await step(page, FRAME_MS);
    const again = await openNextLevelUp(page);
    expect(again.levelUp!.evolution).toBe('windCutter');
  });
});
