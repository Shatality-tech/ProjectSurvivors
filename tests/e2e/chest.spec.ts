import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { grantXp, pickUpgrade, setMove, setUpgradePool, step } from './helpers/runHooks';
import { setStage, stepFrames } from './helpers/waves';
import { dropPickup, openQuiet, read, type PickupsState } from './helpers/pickups';

// Slice 15c AC-2 (docs/slices/15c-elite-chest-pickups.md): the treasure chest. Quiet Knight run on
// neutral stats (skills, gem pickup, spawning off, invincible). The elite's own chest is covered
// in elite.spec; here chests come from `dropPickup('chest', x, y)`, the same path as a real drop.

const PICKUP_KINDS = [
  'redPotion',
  'yggdrasilBerry',
  'awakeningPotion',
  'battleManual',
  'gemVacuum',
];

const spendStat = (page: Page): Promise<string> =>
  page.evaluate(() => {
    try {
      return String(
        (window.__test as unknown as { spendStat(id: string): boolean }).spendStat('str'),
      );
    } catch (error) {
      return (error as Error).name;
    }
  });

/** Walks the Knight right until the chest pick opens (bounded). */
async function walkIntoChest(page: Page): Promise<PickupsState> {
  await setMove(page, 1, 0);
  let s = await read(page);
  for (let i = 0; i < 60 && s.overlay === null; i++) {
    await stepFrames(page, 3);
    s = await read(page);
  }
  await setMove(page, 0, 0);
  expect(s.overlay).toBe('levelUp');
  return s;
}

test.describe('AC-2: chest', () => {
  test('AC-2: a chest lies where dropped and is listed in state().chests', async ({ page }) => {
    await openQuiet(page);
    await dropPickup(page, 'chest', 100, 30);
    const s = await read(page);
    expect(s.chests).toEqual([{ x: 100, y: 30 }]);
    expect(s.pickups).toEqual([]);
  });

  test('AC-2: a chest out of reach does nothing, and never despawns by time', async ({ page }) => {
    await openQuiet(page);
    await dropPickup(page, 'chest', 100, 0);
    await step(page, 30000);
    const s = await read(page);
    expect(s.chests).toHaveLength(1);
    expect(s.overlay).toBeNull();
  });

  test('AC-2: it opens within player radius + 14 px (28 px), not beyond', async ({ page }) => {
    await openQuiet(page);
    await dropPickup(page, 'chest', 29, 0);
    await stepFrames(page, 5);
    let s = await read(page);
    expect(s.overlay).toBeNull();
    expect(s.chests).toHaveLength(1);
    await setStage(page, 1);
    await dropPickup(page, 'chest', 27, 0);
    await stepFrames(page, 5);
    s = await read(page);
    expect(s.overlay).toBe('levelUp');
    expect(s.chests).toEqual([]);
  });

  test('AC-2: walking in removes the chest, pauses the run and opens a chest pick with 3 cards', async ({
    page,
  }) => {
    await openQuiet(page);
    await dropPickup(page, 'chest', 100, 0);
    const s = await walkIntoChest(page);
    expect(s.paused).toBe(true);
    expect(s.chests).toEqual([]);
    expect(s.levelUp!.chest).toBe(true);
    expect(s.levelUp!.choices).toHaveLength(3);
    const ids = s.levelUp!.choices.map((choice) => choice.id);
    expect(new Set(ids).size).toBe(3);
    // The run is paused: stepping changes nothing.
    const frames = s.frames;
    await step(page, 1000);
    expect((await read(page)).frames).toBe(frames);
  });

  test('AC-2: picking applies the card, but level, XP and stat points stay unchanged', async ({
    page,
  }) => {
    await openQuiet(page);
    await grantXp(page, 3); // some XP into the level, so "unchanged" is not just zero
    await stepFrames(page, 2);
    const before = await read(page);
    expect(before.xp).toBe(3);
    await dropPickup(page, 'chest', 100, 0);
    const open = await walkIntoChest(page);
    const card = open.levelUp!.choices[0]!;
    await pickUpgrade(page, 0);
    await stepFrames(page, 2);
    const after = await read(page);
    expect(after.overlay).toBeNull();
    expect(after.paused).toBe(false);
    expect(after.level).toBe(before.level);
    expect(after.xp).toBe(before.xp);
    expect(after.xpToNext).toBe(before.xpToNext);
    expect(after.stats.points).toBe(before.stats.points);
    expect(card.id.length).toBeGreaterThan(0);
  });

  test('AC-2: the stat row is hidden during a chest pick (spending a stat point is refused)', async ({
    page,
  }) => {
    await openQuiet(page);
    await dropPickup(page, 'chest', 100, 0);
    await walkIntoChest(page);
    expect(await spendStat(page)).toBe('false');
    expect((await read(page)).stats.points).toBe(0);
  });

  test('AC-2: on opening, one rolled pickup drops 40 px below the chest spot', async ({ page }) => {
    await openQuiet(page);
    await dropPickup(page, 'chest', 100, 20);
    const s = await walkIntoChest(page);
    expect(s.pickups).toHaveLength(1);
    expect(PICKUP_KINDS).toContain(s.pickups[0]!.kind);
    expect(s.pickups[0]!.x).toBe(100);
    expect(s.pickups[0]!.y).toBe(60);
  });

  test('AC-2: the pickup the chest drops is the same for the same seed', async ({ page }) => {
    const kinds: string[] = [];
    for (let run = 0; run < 2; run++) {
      await openQuiet(page);
      await dropPickup(page, 'chest', 100, 20);
      const s = await walkIntoChest(page);
      kinds.push(s.pickups[0]!.kind);
    }
    expect(kinds[1]).toBe(kinds[0]);
  });

  test('AC-2: pending level-ups come first, the chest pick after them in the same overlay sequence', async ({
    page,
  }) => {
    await openQuiet(page);
    await dropPickup(page, 'chest', 0, 0);
    await grantXp(page, (await read(page)).xpToNext);
    await stepFrames(page, 2);
    let s = await read(page);
    expect(s.overlay).toBe('levelUp');
    const flags: boolean[] = [];
    for (let i = 0; i < 4 && s.overlay === 'levelUp'; i++) {
      flags.push(s.levelUp!.chest);
      if (!s.levelUp!.chest) expect(s.levelUp!.choices).toHaveLength(3);
      await pickUpgrade(page, 0);
      await stepFrames(page, 3);
      s = await read(page);
    }
    expect(flags).toEqual([false, true]);
    expect(s.level).toBe(2);
    expect(s.chests).toEqual([]);
    expect(s.overlay).toBeNull();
  });

  test('AC-2: reroll and banish work during a chest pick', async ({ page }) => {
    await openQuiet(page);
    await setUpgradePool(page, ['bash', 'provoke', 'endure', 'swiftness', 'might']);
    await dropPickup(page, 'chest', 100, 0);
    const open = await walkIntoChest(page);
    const rerolls = open.levelUp!.rerolls;
    const banishes = open.levelUp!.banishes;
    expect(
      await page.evaluate(() =>
        (window.__test as unknown as { rerollUpgrades(): boolean }).rerollUpgrades(),
      ),
    ).toBe(true);
    let s = await read(page);
    expect(s.levelUp!.rerolls).toBe(rerolls - 1);
    expect(s.levelUp!.choices).toHaveLength(3);
    expect(s.levelUp!.chest).toBe(true);
    expect(
      await page.evaluate(() =>
        (window.__test as unknown as { banishUpgrade(i: number): boolean }).banishUpgrade(0),
      ),
    ).toBe(true);
    s = await read(page);
    expect(s.levelUp!.banishes).toBe(banishes - 1);
    expect(s.levelUp!.choices).toHaveLength(3);
  });

  test('AC-2: two chests collected together give two chest picks in a row', async ({ page }) => {
    await openQuiet(page);
    await dropPickup(page, 'chest', 0, 0);
    await dropPickup(page, 'chest', 5, 0);
    await stepFrames(page, 3);
    let s = await read(page);
    const flags: boolean[] = [];
    for (let i = 0; i < 4 && s.overlay === 'levelUp'; i++) {
      flags.push(s.levelUp!.chest);
      await pickUpgrade(page, 0);
      await stepFrames(page, 3);
      s = await read(page);
    }
    expect(flags).toEqual([true, true]);
    expect(s.level).toBe(1);
    expect(s.overlay).toBeNull();
  });
});
