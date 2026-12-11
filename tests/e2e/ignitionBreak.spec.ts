import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { pickUpgrade, step } from './helpers/runHooks';
import { spawnWithHp } from './helpers/bash';
import {
  FRAME_MS,
  HUGE_HP,
  blockBurstsOf,
  openEvolved,
  openKnight,
  openNextLevelUp,
  procCount,
  spawnRootedAt,
  stepUntilHpAtMost,
  stepUntilState,
  takeToLevel5,
  unionState,
} from './helpers/union';

// Slice 19e AC-3 (docs/slices/19e-union-frenzy-ignition-death-bound.md): Ignition Break. Setup:
// ?test=1&seed=1&class=knight, Bash off, spawning and pickup off; Magnum Break and Counter Attack
// to Lv 5, then the evolution card. Counter Attack stays owned (it is the partner of a non-union).

/** The Knight with Ignition Break taken (Counter Attack Lv 5 kept), invincible unless `mortal`. */
const openIgnition = (page: Page, mortal = false) =>
  openEvolved(page, { ids: ['magnumBreak', 'counterAttack'], picks: ['ignitionBreak'], mortal });

/**
 * Spawns `count` UNROOTED enemies of `type` on the player. Ignition Break's own knockback (50 px)
 * moves rooted enemies too, so a rooted toucher would never touch again; chasers walk back into
 * contact and keep the contact hits (and blocks) coming.
 */
async function spawnChasers(page: Page, type = 'walker', count = 3): Promise<void> {
  for (let i = 0; i < count; i++) {
    expect(await spawnWithHp(page, type, 1, { x: i * 6, y: 0 }, HUGE_HP)).toBe(1);
  }
}

test.describe('AC-3: the blast', () => {
  test('AC-3: takes Magnum Break slot; one cast deals 72 at 40 px, 36 at 120 px, nothing at 190 px', async ({
    page,
  }) => {
    await openIgnition(page);
    const skills = (await unionState(page)).skills.map((skill) => skill.id);
    expect(skills).toContain('ignitionBreak');
    expect(skills).not.toContain('magnumBreak');

    await spawnRootedAt(page, [
      { type: 'walker', x: 40, y: 0, hp: 1000 },
      { type: 'walker', x: 120, y: 0, hp: 1000 },
      { type: 'walker', x: 190, y: 0, hp: 1000 },
    ]);
    await step(page, FRAME_MS);
    const state = await unionState(page);
    // Spawn order = list order; burn ticks come later than the first frame.
    expect(1000 - state.enemyList[0]!.hp).toBeCloseTo(72, 6);
    expect(1000 - state.enemyList[1]!.hp).toBeCloseTo(36, 6);
    expect(state.enemyList[2]!.hp).toBe(1000);
  });

  test('AC-3: both enemies hit get burn, the one out of reach does not', async ({ page }) => {
    await openIgnition(page);
    await spawnRootedAt(page, [
      { type: 'walker', x: 40, y: 0, hp: 1000 },
      { type: 'walker', x: 120, y: 0, hp: 1000 },
      { type: 'walker', x: 190, y: 0, hp: 1000 },
    ]);
    await step(page, FRAME_MS);
    const { statuses } = await unionState(page);
    expect(statuses.list[0]).toContain('burn');
    expect(statuses.list[1]).toContain('burn');
    expect(statuses.list[2]).not.toContain('burn');
  });

  test("AC-3: Magnum Break's +20 % physical timed bonus follows the cast (Ignition Break owns the entry)", async ({
    page,
  }) => {
    await openIgnition(page);
    expect((await unionState(page)).timedBonuses!.map((entry) => entry.skill)).toEqual([
      'ignitionBreak',
    ]);
    await spawnRootedAt(page, [{ type: 'walker', x: 40, y: 0, hp: 1000 }]);
    await step(page, FRAME_MS);
    const entry = (await unionState(page)).timedBonuses![0]!;
    expect(entry.skill).toBe('ignitionBreak');
    expect(entry.active).toBe(true);
    expect(entry.glowVisible).toBe(true);
  });

  test('AC-3: the burn ticks hurt the burning walkers afterwards (more than the blast alone)', async ({
    page,
  }) => {
    await openIgnition(page);
    await spawnRootedAt(page, [{ type: 'walker', x: 120, y: 0, hp: 1000 }]);
    await step(page, FRAME_MS);
    const afterBlast = (await unionState(page)).enemyList[0]!.hp;
    expect(afterBlast).toBeCloseTo(964, 6);
    await step(page, 1200);
    expect((await unionState(page)).enemyList[0]!.hp).toBeLessThan(964 - 1e-6);
  });
});

test.describe('AC-3: block-fired bursts', () => {
  test('AC-3: with Counter Attack kept, every block fires exactly one extra Ignition Break (blockBursts = blocks)', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await openIgnition(page, true);
    await spawnChasers(page);
    const state = await stepUntilState(page, (s) => procCount(s, 'blocks') >= 2, 2500);
    expect(state.gameOver).toBeNull();
    const blocks = procCount(state, 'blocks');
    expect(blocks).toBeGreaterThanOrEqual(2);
    expect(blockBurstsOf(state)).toBe(blocks);
  });

  test('AC-3: before any block no block burst has fired', async ({ page }) => {
    await openIgnition(page, true);
    expect(blockBurstsOf(await unionState(page))).toBe(0);
  });

  test('AC-3: a block burst hurts enemies around the player even when none is in cast range (no in-range check)', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await openIgnition(page, true);
    // The toucher is on the player; a far enemy stays out of the 160 px reach.
    await spawnRootedAt(page, [{ type: 'walker', x: 400, y: 0, hp: 1000 }]);
    await spawnChasers(page);
    const state = await stepUntilState(page, (s) => procCount(s, 'blocks') >= 1, 2500);
    expect(blockBurstsOf(state)).toBe(procCount(state, 'blocks'));
    // The enemy at 400 px is untouched by any burst.
    const far = state.enemyList.find((enemy) => enemy.x > 300)!;
    expect(far.hp).toBe(1000);
  });

  test('AC-3: the run end stops block bursts: none after the player dies', async ({ page }) => {
    test.setTimeout(120_000);
    await openIgnition(page, true);
    await spawnChasers(page, 'brute');
    // Wear the player down in chunks (fast), then go frame by frame so the death frame is exact.
    await stepUntilHpAtMost(page, 20);
    const dead = await stepUntilState(page, (s) => s.gameOver !== null, 2500);
    const bursts = blockBurstsOf(dead);
    await step(page, 3000);
    expect(blockBurstsOf(await unionState(page))).toBe(bursts);
  });
});

test.describe('AC-3: evolving while the timed bonus is on', () => {
  test('AC-3: picking Ignition Break while Magnum Break +20 % is on ends the bonus at once (plain stats, no glow)', async ({
    page,
  }) => {
    await openKnight(page);
    await takeToLevel5(page, ['magnumBreak', 'counterAttack']);
    // A walker in reach makes Magnum Break cast and start its bonus (Bash is the starting skill).
    await spawnRootedAt(page, [{ type: 'walker', x: 40, y: 0, hp: HUGE_HP }]);
    const boosted = await stepUntilState(
      page,
      (s) => s.timedBonuses!.some((entry) => entry.skill === 'magnumBreak' && entry.active),
      60,
    );
    expect(boosted.timedBonuses![0]!.glowVisible).toBe(true);
    const bashBoosted = boosted.skills.find((skill) => skill.id === 'bash')!.damage;

    const open = await openNextLevelUp(page);
    expect(open.levelUp!.evolution).toBe('ignitionBreak');
    await pickUpgrade(page, 3);
    // Read straight after the pick, before a frame can start a new bonus with the ready Ignition Break.
    const after = await unionState(page);
    const entry = after.timedBonuses!.find((bonus) => bonus.skill === 'ignitionBreak');
    expect(entry).toBeDefined();
    expect(entry!.active).toBe(false);
    expect(entry!.glowVisible).toBe(false);
    const bashPlain = after.skills.find((skill) => skill.id === 'bash')!.damage;
    expect(bashPlain).toBeLessThan(bashBoosted);
    expect(bashPlain).toBeCloseTo(bashBoosted / 1.2, 6);
  });
});

test.describe('AC-5: Death Bound still counts as Counter Attack', () => {
  test('AC-5: with Death Bound owned and Magnum Break Lv 5, Ignition Break is offered; its blocks fire Ignition Break', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await openEvolved(page, {
      ids: ['counterAttack', 'hpRecovery'],
      picks: ['deathBound'],
    });
    await takeToLevel5(page, ['magnumBreak']);
    const open = await openNextLevelUp(page);
    expect(open.levelUp!.evolution).toBe('ignitionBreak');
    await pickUpgrade(page, 3);
    await step(page, FRAME_MS);
    const owned = await unionState(page);
    expect(owned.evolutions).toEqual(['deathBound', 'ignitionBreak']);
    expect(owned.skills.map((skill) => skill.id)).toEqual(
      expect.arrayContaining(['deathBound', 'ignitionBreak']),
    );

    await page.evaluate(() =>
      (window.__test as unknown as { setInvincible(on: boolean): void }).setInvincible(false),
    );
    await spawnChasers(page);
    const state = await stepUntilState(page, (s) => procCount(s, 'blocks') >= 1, 2500);
    expect(blockBurstsOf(state)).toBe(procCount(state, 'blocks'));
  });
});
