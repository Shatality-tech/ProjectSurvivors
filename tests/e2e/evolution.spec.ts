import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { xpToNext } from '../../src/progression/rules/xpCurve';
import {
  grantXp,
  pickUpgrade,
  setInvincible,
  setMove,
  setUpgradePool,
  step,
} from './helpers/runHooks';
import { openClass, rootAll, spawnWithHp } from './helpers/bash';
import { setSkillOn, takeUpgradeTimes } from './helpers/loadout';
import { FRAME_MS, HUGE_HP } from './helpers/knightKit';

// Slice 19 AC-4 (the highlighted 4th card) and AC-5 (Tension Relax). Common setup:
// ?test=1&seed=1&class=knight, spawning off, pickup off, invincible unless the case is mortal.
// Increase HP Recovery and Sword Mastery reach Lv 5 through setUpgradePool + grantXp + pickUpgrade.

interface EvolutionState {
  elapsedMs: number;
  overlay: 'levelUp' | 'pause' | null;
  passives: Record<string, number> | null;
  evolutions: string[];
  regenPerSecond: number;
  player: { x: number; y: number; hp: number; maxHp: number } | null;
  levelUp: {
    choices: { id: string; level: number }[];
    evolution: string | null;
    layout: {
      cardWidth: number;
      cardHeight: number;
      cardCount: number;
      cardCenters: number[];
    } | null;
  } | null;
}

const GAME_WIDTH = 960;
const GAME_HEIGHT = 540;

const read = (page: Page): Promise<EvolutionState> =>
  page.evaluate(() => window.__test!.state() as unknown as EvolutionState);

/** Opens the Knight run and takes Increase HP Recovery and Sword Mastery to Lv 5; overlay closed. */
async function openReadyKnight(page: Page, mortal = false): Promise<void> {
  await openClass(page, 'knight', !mortal);
  await setSkillOn(page, false, 'bash');
  await takeUpgradeTimes(page, 'hpRecovery', 5);
  await takeUpgradeTimes(page, 'swordMastery', 5);
  await step(page, 100);
  const s = await read(page);
  expect(s.passives!.hpRecovery).toBe(5);
  expect(s.passives!.swordMastery).toBe(5);
  expect(s.overlay).toBeNull();
}

/** Gains the next level and steps once so the overlay opens; returns the open state. */
async function openNextLevelUp(page: Page): Promise<EvolutionState> {
  const progress = await page.evaluate(
    () => window.__test!.state() as unknown as { xp: number; xpToNext: number },
  );
  await grantXp(page, progress.xpToNext - progress.xp);
  await step(page, 100);
  const s = await read(page);
  expect(s.levelUp, 'level-up open').not.toBeNull();
  return s;
}

/** Opens the Knight and the level-up with the 4th card showing. */
async function openEvolutionCard(page: Page): Promise<void> {
  await openReadyKnight(page);
  await setUpgradePool(page, null);
  const s = await openNextLevelUp(page);
  expect(s.levelUp!.evolution).toBe('tensionRelax');
}

test('AC-4: with Increase HP Recovery and Sword Mastery at Lv 5 the level-up has 3 normal choices and levelUp.evolution is tensionRelax', async ({
  page,
}) => {
  await openReadyKnight(page);
  await setUpgradePool(page, null);
  const s = await openNextLevelUp(page);
  expect(s.levelUp!.choices).toHaveLength(3);
  expect(s.levelUp!.evolution).toBe('tensionRelax');
  expect(s.levelUp!.choices.map((choice) => choice.id)).not.toContain('tensionRelax');
});

test('AC-4: with no ready recipe levelUp.evolution is null and the layout has 3 cards', async ({
  page,
}) => {
  await openClass(page, 'knight');
  const s = await openNextLevelUp(page);
  expect(s.levelUp!.evolution).toBeNull();
  expect(s.levelUp!.choices).toHaveLength(3);
  expect(s.levelUp!.layout!.cardCount).toBe(3);
  expect(s.levelUp!.layout!.cardCenters).toHaveLength(3);
});

test('AC-4: Increase HP Recovery at Lv 5 with Sword Mastery at Lv 4 is not ready', async ({
  page,
}) => {
  await openClass(page, 'knight');
  await setSkillOn(page, false, 'bash');
  await takeUpgradeTimes(page, 'hpRecovery', 5);
  await takeUpgradeTimes(page, 'swordMastery', 4);
  await setUpgradePool(page, null);
  await step(page, 100);
  const s = await openNextLevelUp(page);
  expect(s.levelUp!.evolution).toBeNull();
});

test('AC-4: a Wizard never gets an evolution card (no recipes)', async ({ page }) => {
  await openClass(page, 'wizard');
  const s = await openNextLevelUp(page);
  expect(s.levelUp!.evolution).toBeNull();
  expect(s.levelUp!.layout!.cardCount).toBe(3);
});

test('AC-4: pickUpgrade(3) takes Tension Relax and closes the overlay', async ({ page }) => {
  await openEvolutionCard(page);
  await pickUpgrade(page, 3);
  await step(page, FRAME_MS);
  const s = await read(page);
  expect(s.evolutions).toEqual(['tensionRelax']);
  expect(s.levelUp).toBeNull();
  expect(s.overlay).toBeNull();
});

test('AC-4: key 4 takes Tension Relax', async ({ page }) => {
  await openEvolutionCard(page);
  await page.keyboard.press('4');
  await step(page, FRAME_MS);
  const s = await read(page);
  expect(s.evolutions).toEqual(['tensionRelax']);
  expect(s.levelUp).toBeNull();
});

test('AC-4: a click on the 4th card takes Tension Relax', async ({ page }) => {
  await openEvolutionCard(page);
  const layout = (await read(page)).levelUp!.layout!;
  const box = await page.locator('canvas').boundingBox();
  expect(box).not.toBeNull();
  // The cards are centred vertically on the 960 x 540 canvas.
  const centreX = layout.cardCenters[3]!;
  await page.mouse.click(
    box!.x + (centreX * box!.width) / GAME_WIDTH,
    box!.y + ((GAME_HEIGHT / 2) * box!.height) / GAME_HEIGHT,
  );
  await step(page, FRAME_MS);
  const s = await read(page);
  expect(s.evolutions).toEqual(['tensionRelax']);
  expect(s.levelUp).toBeNull();
});

test('AC-4: picking one of the 3 normal cards keeps the recipe ready: the 4th card shows again at the next level-up', async ({
  page,
}) => {
  await openEvolutionCard(page);
  await pickUpgrade(page, 0);
  await step(page, 100);
  const next = await openNextLevelUp(page);
  expect(next.levelUp!.evolution).toBe('tensionRelax');
  expect((await read(page)).evolutions).toEqual([]);
});

test('AC-4: two queued level-ups: skipping the evolution on the first still offers it on the second', async ({
  page,
}) => {
  await openReadyKnight(page);
  await setUpgradePool(page, null);
  const progress = await page.evaluate(
    () => window.__test!.state() as unknown as { level: number; xp: number; xpToNext: number },
  );
  // Finish this level and the next one: exactly two level-ups queued.
  await grantXp(page, progress.xpToNext - progress.xp + xpToNext(progress.level + 1));
  await step(page, 100);
  expect((await read(page)).levelUp!.evolution).toBe('tensionRelax');
  await pickUpgrade(page, 0);
  const second = await read(page);
  expect(second.levelUp).not.toBeNull();
  expect(second.levelUp!.evolution).toBe('tensionRelax');
});

test('AC-4: with no ready recipe key 4 does nothing (the overlay stays open, nothing is picked)', async ({
  page,
}) => {
  await openClass(page, 'knight');
  const open = await openNextLevelUp(page);
  await page.keyboard.press('4');
  await step(page, FRAME_MS);
  const after = await read(page);
  expect(after.levelUp).not.toBeNull();
  expect(after.overlay).toBe('levelUp');
  expect(after.levelUp!.choices).toEqual(open.levelUp!.choices);
  expect(after.evolutions).toEqual([]);
});

test('AC-4: pickUpgrade(3) with no ready recipe throws RangeError', async ({ page }) => {
  await openClass(page, 'knight');
  await openNextLevelUp(page);
  const name = await page.evaluate(() => {
    try {
      window.__test!.pickUpgrade(3);
      return 'none';
    } catch (error) {
      return (error as Error).name;
    }
  });
  expect(name).toBe('RangeError');
  expect((await read(page)).levelUp).not.toBeNull();
});

test('AC-4: once the last pending level-up is resolved levelUp is null and key 4 does nothing', async ({
  page,
}) => {
  await openEvolutionCard(page);
  await pickUpgrade(page, 0); // a normal card; the recipe stays ready
  await step(page, 100);
  expect((await read(page)).levelUp).toBeNull();
  const before = await read(page);
  await page.keyboard.press('4');
  await step(page, 100);
  const after = await read(page);
  expect(after.evolutions).toEqual([]);
  expect(after.levelUp).toBeNull();
  expect(after.passives).toEqual(before.passives);
});

test('AC-4: the 4 cards fit side by side inside the 960 x 540 canvas without overlapping', async ({
  page,
}) => {
  await openEvolutionCard(page);
  const layout = (await read(page)).levelUp!.layout!;
  expect(layout.cardCount).toBe(4);
  expect(layout.cardCenters).toHaveLength(4);
  for (let index = 0; index < 4; index++) {
    const centre = layout.cardCenters[index]!;
    expect(centre - layout.cardWidth / 2, `card ${index} left edge`).toBeGreaterThanOrEqual(0);
    expect(centre + layout.cardWidth / 2, `card ${index} right edge`).toBeLessThanOrEqual(
      GAME_WIDTH,
    );
    if (index > 0) {
      const gap = centre - layout.cardCenters[index - 1]! - layout.cardWidth;
      expect(gap, `gap before card ${index}`).toBeGreaterThanOrEqual(0);
    }
  }
  expect(layout.cardHeight).toBeLessThanOrEqual(GAME_HEIGHT);
});

test('AC-4: with 3 cards the layout is unchanged (card width 240, gap 30, centred on 480)', async ({
  page,
}) => {
  await openClass(page, 'knight');
  const layout = (await openNextLevelUp(page)).levelUp!.layout!;
  expect(layout.cardCount).toBe(3);
  expect(layout.cardWidth).toBe(240);
  expect(layout.cardHeight).toBe(180);
  expect(layout.cardCenters).toEqual([210, 480, 750]);
});

test('AC-5: picking Tension Relax removes Increase HP Recovery, keeps Sword Mastery at Lv 5 and lists the evolution', async ({
  page,
}) => {
  await openEvolutionCard(page);
  await pickUpgrade(page, 3);
  await step(page, FRAME_MS);
  const s = await read(page);
  expect(s.passives!.hpRecovery).toBe(0);
  expect(s.passives!.swordMastery).toBe(5);
  expect(s.evolutions).toEqual(['tensionRelax']);
});

test('AC-5: Tension Relax and Increase HP Recovery are never offered again (30 level-ups, full catalog)', async ({
  page,
}) => {
  await openEvolutionCard(page);
  await pickUpgrade(page, 3);
  await step(page, FRAME_MS);
  for (let round = 0; round < 30; round++) {
    const s = await openNextLevelUp(page);
    const ids = s.levelUp!.choices.map((choice) => choice.id);
    expect(ids, `round ${round}`).not.toContain('hpRecovery');
    expect(ids, `round ${round}`).not.toContain('tensionRelax');
    // A ready Sonic Wave is allowed (Bash may reach L5); Tension Relax never comes back.
    expect(s.levelUp!.evolution, `round ${round}`).not.toBe('tensionRelax');
    expect(s.levelUp!.layout!.cardCount, `round ${round}`).toBe(
      s.levelUp!.evolution === null ? 3 : 4,
    );
    await pickUpgrade(page, 0);
    await step(page, FRAME_MS);
  }
  expect((await read(page)).evolutions).toEqual(['tensionRelax']);
});

test('AC-5: regenPerSecond is 2.5 with Increase HP Recovery at Lv 5 and 0 with none (before the evolution)', async ({
  page,
}) => {
  await openClass(page, 'knight');
  expect((await read(page)).regenPerSecond).toBe(0);
  await takeUpgradeTimes(page, 'hpRecovery', 5);
  await step(page, 100);
  expect((await read(page)).regenPerSecond).toBeCloseTo(2.5, 9);
});

test('AC-5: a never-hit player has 9 HP/s from 2 s into the run (x3 counts from run start)', async ({
  page,
}) => {
  await openEvolutionCard(page);
  await pickUpgrade(page, 3);
  await step(page, FRAME_MS);
  const s = await read(page);
  // Reaching Lv 5 + 5 took run time; the check holds from 2000 ms of run clock on.
  if (s.elapsedMs < 2000) await step(page, 2000 - s.elapsedMs);
  await step(page, FRAME_MS);
  expect((await read(page)).regenPerSecond).toBe(9);
});

/** Spawns a rooted walker 100 px to the right of the mortal, evolved player at (0, 0). */
async function evolvedMortalWithWalker(page: Page): Promise<void> {
  await openReadyKnight(page, true);
  await setUpgradePool(page, null);
  await openNextLevelUp(page);
  await pickUpgrade(page, 3);
  await step(page, FRAME_MS);
  expect(await spawnWithHp(page, 'walker', 1, { x: 100, y: 0 }, HUGE_HP)).toBe(1);
  await rootAll(page);
}

/**
 * Walks right until the walker's contact damage lands, then stops; returns the state of that frame.
 * The player stands inside the walker's contact range afterwards.
 */
async function walkIntoWalker(page: Page, maxFrames = 300): Promise<EvolutionState> {
  const startHp = (await read(page)).player!.hp;
  await setMove(page, 1, 0);
  for (let frame = 0; frame < maxFrames; frame++) {
    await step(page, FRAME_MS);
    const s = await read(page);
    if (s.player!.hp < startHp - 1) {
      await setMove(page, 0, 0);
      return s;
    }
  }
  throw new Error('the walker never hit the player');
}

/** Steps 300 ms to the left (about 45 px, clear of the walker's contact range), then stands still. */
async function leaveWalker(page: Page): Promise<void> {
  await setMove(page, -1, 0);
  await step(page, 300);
  await setMove(page, 0, 0);
}

test('AC-5: after a hit regen is 3 HP/s for 2000 ms, then 9 HP/s; blocked hits (hit window) do not restart it', async ({
  page,
}) => {
  await evolvedMortalWithWalker(page);
  const hit = await walkIntoWalker(page);
  expect(hit.regenPerSecond).toBe(3);

  // Stay on the walker inside the 500 ms hit window: the blocked hit must not restart the 2000 ms.
  await step(page, 300);
  expect((await read(page)).regenPerSecond).toBe(3);
  await setMove(page, -1, 0);

  // Just before 2000 ms since the first hit: still 3. Just after: 9.
  const now = (await read(page)).elapsedMs;
  await step(page, hit.elapsedMs + 1900 - now);
  expect((await read(page)).regenPerSecond).toBe(3);
  await step(page, 2 * FRAME_MS + 100);
  expect((await read(page)).regenPerSecond).toBe(9);
});

test('AC-5: a new hit that lands restarts the 2000 ms window (9 HP/s back to 3 HP/s)', async ({
  page,
}) => {
  await evolvedMortalWithWalker(page);
  await walkIntoWalker(page);
  await leaveWalker(page);
  await step(page, 2400);
  expect((await read(page)).regenPerSecond).toBe(9);

  // Walk back onto the walker: the hit window is long over, so the hit lands.
  const second = await walkIntoWalker(page);
  expect(second.regenPerSecond).toBe(3);
});

test('AC-5: hits blocked by test invincibility do not restart it (still 9 HP/s)', async ({
  page,
}) => {
  await evolvedMortalWithWalker(page);
  await walkIntoWalker(page);
  await leaveWalker(page);
  await step(page, 2400);
  expect((await read(page)).regenPerSecond).toBe(9);

  await setInvincible(page, true);
  await setMove(page, 1, 0);
  await step(page, 600); // walks back onto the walker
  const s = await read(page);
  expect(s.player!.x).toBeGreaterThan(60);
  expect(s.regenPerSecond).toBe(9);
});

test('AC-5: Tension Relax regenerates 3 HP/s inside the window: HP +0.3 over 100 ms', async ({
  page,
}) => {
  await evolvedMortalWithWalker(page);
  await walkIntoWalker(page);
  const before = (await read(page)).player!.hp;
  await step(page, 100);
  const after = (await read(page)).player!.hp;
  expect(after - before).toBeCloseTo(0.3, 1);
});
