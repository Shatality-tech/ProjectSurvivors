import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { dropGem, grantXp, setMove, setSkills, step } from './helpers/runHooks';
import { waitLoaded } from './helpers/audio';
import { stepFrames } from './helpers/waves';
import {
  collect,
  dropPickup,
  dropPickupError,
  openQuiet,
  openQuietWithGems,
  read,
  spawnEnemy,
  wound,
} from './helpers/pickups';

// Slice 15c AC-3, AC-6 (docs/slices/15c-elite-chest-pickups.md): pickup effects, ranges, timers and
// call-outs. Quiet run, idle player at (0, 0) (player radius 14, pickup radius 8: reach 22 px).
// Knight on neutral stats; the XP cases use the Wizard (no stats, so no INT XP bonus).

const GATE_TOLERANCE_MS = 40;

test.describe('AC-3: collecting', () => {
  test('AC-3: a pickup is collected within player radius + 8 px (22 px), not beyond', async ({
    page,
  }) => {
    await openQuiet(page);
    await dropPickup(page, 'redPotion', 23, 0);
    await stepFrames(page, 5);
    expect((await read(page)).pickups).toHaveLength(1);
    await dropPickup(page, 'redPotion', 21, 0);
    await stepFrames(page, 5);
    expect((await read(page)).pickups).toEqual([{ kind: 'redPotion', x: 23, y: 0 }]);
  });

  test('AC-3: dropPickup rejects an unknown kind with RangeError', async ({ page }) => {
    await openQuiet(page);
    expect(await dropPickupError(page, 'goldCoin')).toBe('RangeError');
    expect((await read(page)).pickups).toEqual([]);
  });

  test('AC-3: Red Potion heals 30 HP', async ({ page }) => {
    await openQuiet(page);
    const hpLeft = await wound(page, 45);
    await collect(page, 'redPotion');
    const s = await read(page);
    expect(s.player!.hp).toBeCloseTo(hpLeft + 30, 5);
  });

  test('AC-3: Red Potion is capped at max HP', async ({ page }) => {
    await openQuiet(page);
    await wound(page, 1); // one Tarou hit, far less than 30
    const s0 = await read(page);
    expect(s0.player!.maxHp - s0.player!.hp).toBeLessThan(30);
    await collect(page, 'redPotion');
    const s = await read(page);
    expect(s.player!.hp).toBe(s.player!.maxHp);
  });

  test('AC-3: Red Potion at full HP is still collected and changes nothing', async ({ page }) => {
    await openQuiet(page);
    await collect(page, 'redPotion');
    const s = await read(page);
    expect(s.player!.hp).toBe(s.player!.maxHp);
  });

  test('AC-3: Yggdrasil Berry restores HP to max', async ({ page }) => {
    await openQuiet(page);
    await wound(page, 60);
    const s0 = await read(page);
    expect(s0.player!.maxHp - s0.player!.hp).toBeGreaterThan(30);
    await collect(page, 'yggdrasilBerry');
    const s = await read(page);
    expect(s.player!.hp).toBe(s.player!.maxHp);
  });

  test('AC-3: Awakening Potion sets a 10000 ms timer and cooldown scale 0.75, which end together', async ({
    page,
  }) => {
    await openQuiet(page);
    let s = await read(page);
    expect(s.pickupBuffs).toEqual({ awakeningMs: 0, battleManualMs: 0 });
    expect(s.pickupCooldownScale).toBe(1);
    await collect(page, 'awakeningPotion');
    s = await read(page);
    expect(s.pickupBuffs.awakeningMs).toBeGreaterThan(9900);
    expect(s.pickupBuffs.awakeningMs).toBeLessThanOrEqual(10000);
    expect(s.pickupBuffs.battleManualMs).toBe(0);
    expect(s.pickupCooldownScale).toBe(0.75);

    await step(page, 4000);
    s = await read(page);
    expect(s.pickupBuffs.awakeningMs).toBeGreaterThan(5800);
    expect(s.pickupBuffs.awakeningMs).toBeLessThan(6100);
    expect(s.pickupCooldownScale).toBe(0.75);

    await step(page, 6200);
    s = await read(page);
    expect(s.pickupBuffs.awakeningMs).toBe(0);
    expect(s.pickupCooldownScale).toBe(1);
  });

  test('AC-3: collecting Awakening again resets the timer to the full length (no stacking)', async ({
    page,
  }) => {
    await openQuiet(page);
    await collect(page, 'awakeningPotion');
    await step(page, 6000);
    expect((await read(page)).pickupBuffs.awakeningMs).toBeLessThan(4200);
    await collect(page, 'awakeningPotion');
    const s = await read(page);
    expect(s.pickupBuffs.awakeningMs).toBeGreaterThan(9900);
    expect(s.pickupBuffs.awakeningMs).toBeLessThanOrEqual(10000);
    expect(s.pickupCooldownScale).toBe(0.75);
  });

  test('AC-3: Battle Manual sets a 30000 ms timer, and collecting it again resets it', async ({
    page,
  }) => {
    await openQuiet(page);
    await collect(page, 'battleManual');
    let s = await read(page);
    expect(s.pickupBuffs.battleManualMs).toBeGreaterThan(29900);
    expect(s.pickupBuffs.battleManualMs).toBeLessThanOrEqual(30000);
    expect(s.pickupBuffs.awakeningMs).toBe(0);
    await step(page, 20000);
    expect((await read(page)).pickupBuffs.battleManualMs).toBeLessThan(10200);
    await collect(page, 'battleManual');
    s = await read(page);
    expect(s.pickupBuffs.battleManualMs).toBeGreaterThan(29900);
    await step(page, 30100);
    expect((await read(page)).pickupBuffs.battleManualMs).toBe(0);
  });

  test('AC-3: both timers run side by side', async ({ page }) => {
    await openQuiet(page);
    await collect(page, 'awakeningPotion');
    await collect(page, 'battleManual');
    const s = await read(page);
    expect(s.pickupBuffs.awakeningMs).toBeGreaterThan(9800);
    expect(s.pickupBuffs.battleManualMs).toBeGreaterThan(29800);
  });

  test('AC-3: the timers stop while the run is paused (level-up overlay)', async ({ page }) => {
    await openQuiet(page);
    await collect(page, 'awakeningPotion');
    await collect(page, 'battleManual');
    await step(page, 2000);
    const running = await read(page);
    await grantXp(page, running.xpToNext);
    await stepFrames(page, 2);
    const paused = await read(page);
    expect(paused.overlay).toBe('levelUp');
    await step(page, 5000);
    const still = await read(page);
    expect(still.pickupBuffs).toEqual(paused.pickupBuffs);
    expect(paused.pickupBuffs.awakeningMs).toBeGreaterThan(7800);
  });

  test('AC-3: Awakening shortens the next skill gate to 75 % for a fire inside the window', async ({
    page,
  }) => {
    // Bash (1000 ms cooldown) on a rooted target in reach: the gap between two casts is the gate.
    const castGaps = async (withAwakening: boolean): Promise<number[]> => {
      await openQuiet(page);
      await setSkills(page, false);
      if (withAwakening) await collect(page, 'awakeningPotion');
      expect(await spawnEnemy(page, 'thiefBugMale', 1, { x: 60, y: 0 }, 100000)).toBe(1);
      await page.evaluate(() =>
        (
          window.__test as unknown as {
            applyStatus(t: string, s: string, o: { durationMs: number }): number;
          }
        ).applyStatus('all', 'root', { durationMs: 60000 }),
      );
      await setSkills(page, true);
      const times: number[] = [];
      let fired = (await read(page)).strikes?.fired ?? 0;
      for (let frame = 0; frame < 400 && times.length < 3; frame++) {
        await step(page, 17);
        const s = await read(page);
        const now = s.strikes?.fired ?? 0;
        if (now > fired) times.push(s.elapsedMs);
        fired = now;
      }
      return times.slice(1).map((time, index) => time - times[index]!);
    };
    const normal = await castGaps(false);
    expect(normal.length).toBeGreaterThan(0);
    expect(Math.abs(normal[0]! - 1000)).toBeLessThanOrEqual(GATE_TOLERANCE_MS);
    const boosted = await castGaps(true);
    expect(boosted.length).toBeGreaterThan(0);
    expect(Math.abs(boosted[0]! - 750)).toBeLessThanOrEqual(GATE_TOLERANCE_MS);
  });
});

test.describe('AC-3: Battle Manual XP (Wizard, no INT bonus)', () => {
  const xpOf = async (page: Page) => (await read(page)).xp;

  test('AC-3: without the Manual a gem of 2 gives 2 XP', async ({ page }) => {
    await openQuietWithGems(page, 'wizard');
    await dropGem(page, 10, 0, 2);
    await stepFrames(page, 5);
    expect(await xpOf(page)).toBe(2);
  });

  test('AC-3: with the Manual a gem of 2 gives 3 XP (x1.5)', async ({ page }) => {
    await openQuietWithGems(page, 'wizard');
    await collect(page, 'battleManual');
    await dropGem(page, 10, 0, 2);
    await stepFrames(page, 5);
    expect(await xpOf(page)).toBe(3);
  });

  test('AC-3: the boosted XP is floored to an integer (a gem of 3 gives 4)', async ({ page }) => {
    await openQuietWithGems(page, 'wizard');
    await collect(page, 'battleManual');
    await dropGem(page, 10, 0, 3);
    await stepFrames(page, 5);
    expect(await xpOf(page)).toBe(4);
  });

  test('AC-3: the fraction carries to the next gem as INT does (1 then 1 gives 1 + 2 = 3)', async ({
    page,
  }) => {
    await openQuietWithGems(page, 'wizard');
    await collect(page, 'battleManual');
    await dropGem(page, 10, 0, 1);
    await stepFrames(page, 5);
    expect(await xpOf(page)).toBe(1);
    await dropGem(page, 10, 0, 1);
    await stepFrames(page, 5);
    expect(await xpOf(page)).toBe(3);
  });

  test('AC-3: grantXp is not boosted by the Manual', async ({ page }) => {
    await openQuietWithGems(page, 'wizard');
    await collect(page, 'battleManual');
    await grantXp(page, 3);
    await stepFrames(page, 2);
    expect(await xpOf(page)).toBe(3);
  });

  test('AC-3: after the 30000 ms the boost is gone', async ({ page }) => {
    await openQuietWithGems(page, 'wizard');
    await collect(page, 'battleManual');
    await step(page, 30100);
    await dropGem(page, 10, 0, 2);
    await stepFrames(page, 5);
    expect(await xpOf(page)).toBe(2);
  });
});

test.describe('AC-3: gem vacuum', () => {
  test('AC-3: a far gem stays put until the vacuum is collected, then flies to the player', async ({
    page,
  }) => {
    await openQuietWithGems(page, 'wizard');
    await dropGem(page, 500, 0, 2);
    await step(page, 1000);
    let s = await read(page);
    expect(s.gems!.active).toBe(1);
    expect(s.xp).toBe(0);
    await collect(page, 'gemVacuum');
    await setMove(page, 0, 0);
    await step(page, 2500); // 500 px at 300 px/s
    s = await read(page);
    expect(s.gems!.active).toBe(0);
    expect(s.xp).toBe(2);
  });

  test('AC-3: the vacuum pulls every active gem, near and far', async ({ page }) => {
    await openQuietWithGems(page, 'wizard');
    await dropGem(page, 400, 0, 1);
    await dropGem(page, -300, 200, 1);
    await dropGem(page, 0, -450, 1);
    await collect(page, 'gemVacuum');
    await step(page, 2500);
    const s = await read(page);
    expect(s.gems!.active).toBe(0);
    expect(s.xp).toBe(3);
  });

  test('AC-3: the vacuum with no gem on the field is collected and harmless', async ({ page }) => {
    await openQuietWithGems(page, 'wizard');
    await collect(page, 'gemVacuum');
    expect((await read(page)).gems!.active).toBe(0);
  });
});

test.describe('AC-6: feedback', () => {
  const NAMES: [string, string][] = [
    ['redPotion', 'Red Potion'],
    ['yggdrasilBerry', 'Yggdrasil Berry'],
    ['awakeningPotion', 'Awakening Potion'],
    ['battleManual', 'Battle Manual'],
    ['gemVacuum', 'Gem vacuum'],
  ];

  for (const [kind, name] of NAMES) {
    test(`AC-6: collecting ${kind} shows the call-out "${name}"`, async ({ page }) => {
      await openQuiet(page);
      const before = (await read(page)).callOut?.shownCount ?? 0;
      await collect(page, kind);
      const s = await read(page);
      expect(s.callOut!.text).toBe(name);
      expect(s.callOut!.shownCount).toBe(before + 1);
    });
  }

  test('AC-6: collecting plays the pickup sound once', async ({ page }) => {
    await openQuiet(page);
    await waitLoaded(page, ['pickup']);
    const before = (await read(page)).audio!.played.pickup!;
    await collect(page, 'redPotion');
    expect((await read(page)).audio!.played.pickup).toBe(before + 1);
  });
});
