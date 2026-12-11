import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { xpToNext } from '../../src/progression/rules/xpCurve';
import {
  NEUTRAL_STATS,
  STAT_IDS,
  dropGem,
  open,
  pickUpgrade,
  grantXp,
  setPickup,
  setStats,
  setUpgradePool,
  spendStat,
  step,
  type StatId,
  type StatValuesInput,
} from './helpers/runHooks';
import { loadoutState, setSkillOn, takeUpgrade } from './helpers/loadout';
import {
  FRAME_MS,
  hpAtX,
  openEvolved,
  procCount,
  spawnRootedAt,
  stepUntilState,
  unionState,
} from './helpers/union';

// Slice 43 (docs/slices/43-stat-points-core-effects.md) AC-1..AC-6 on the running game. Hooks used:
// __test.spendStat(id), __test.setStats(values | null), state().stats, state().levelUp.stats,
// state().pause.stats. Knight runs here use the shipped base stats unless a test calls setStats.

const KNIGHT_BASE: StatValuesInput = { str: 5, agi: 2, vit: 5, int: 1, dex: 2, luk: 1 };
const CANVAS_WIDTH = 960;
const CANVAS_HEIGHT = 540;
const KNIGHT_URL = '?test=1&seed=1&class=knight';

interface StatEffectsState {
  damageBonus: number;
  physicalDamageBonus: number;
  moveSpeedBonus: number;
  maxHpAdd: number;
  hpRegenAdd: number;
  xpGainBonus: number;
  cooldownReduction: number;
  pickupRadiusBonus: number;
  contactDamageCut: number;
}
interface StatsState {
  enabled: boolean;
  values: StatValuesInput;
  points: number;
  /** Cost of the next raise per stat; null at 99. */
  nextCost: Record<StatId, number | null>;
  effects: StatEffectsState;
}
interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
interface StatButtonState extends Rect {
  id: StatId;
  label: string;
  enabled: boolean;
}
interface LevelUpStatsState {
  points: number;
  buttons: StatButtonState[];
  bounds: Rect;
}
interface StatsFullState {
  overlay: 'levelUp' | 'pause' | null;
  level: number;
  xp: number;
  xpToNext: number;
  elapsedMs: number;
  kills: number;
  stats: StatsState;
  levelUp: { choices: { id: string; level: number }[]; stats: LevelUpStatsState | null } | null;
  pause: { stats: string[] | null } | null;
  player: { hp: number; maxHp: number; speed: number } | null;
}

const read = (page: Page): Promise<StatsFullState> =>
  page.evaluate(() => window.__test!.state() as unknown as StatsFullState);

/** Opens `query` with the shipped class base stats (no neutralising), spawning off, invincible. */
const openShipped = (page: Page, query = KNIGHT_URL) => open(page, query, true, false);

/** Answers level-ups with card 0 until none is open. */
async function resolveAll(page: Page): Promise<void> {
  for (let guard = 0; guard < 120; guard++) {
    if ((await read(page)).levelUp === null) return;
    await pickUpgrade(page, 0);
  }
  throw new Error('level-ups never ran out');
}

/** Real mouse click on a stat button of the open overlay (rect in 960x540 game pixels). */
async function clickStat(page: Page, id: StatId): Promise<void> {
  const row = (await read(page)).levelUp!.stats!;
  const button = row.buttons.find((entry) => entry.id === id)!;
  const box = (await page.locator('canvas').first().boundingBox())!;
  await page.mouse.click(
    box.x + ((button.x + button.width / 2) * box.width) / CANVAS_WIDTH,
    box.y + ((button.y + button.height / 2) * box.height) / CANVAS_HEIGHT,
  );
  await step(page, FRAME_MS);
}

async function pressKey(page: Page, key: string): Promise<void> {
  await page.keyboard.press(key);
  await step(page, FRAME_MS);
}

test.describe('AC-1: cost and banking', () => {
  test('AC-1: a Knight that gains 3 levels from one XP grant has 3 banked points', async ({
    page,
  }) => {
    await openShipped(page);
    expect((await read(page)).stats.points).toBe(0);
    await grantXp(page, xpToNext(1) + xpToNext(2) + xpToNext(3));
    await step(page, 100);
    const s = await read(page);
    expect(s.level).toBe(4);
    expect(s.stats.points).toBe(3);
  });

  test('AC-1: 3 banked points and STR 9: raising STR gives 10 and 2 points; the next raise costs 2 and leaves 0', async ({
    page,
  }) => {
    await openShipped(page);
    await setStats(page, { ...KNIGHT_BASE, str: 9 });
    await grantXp(page, xpToNext(1) + xpToNext(2) + xpToNext(3));
    await step(page, 100);
    expect((await read(page)).stats.points).toBe(3);
    expect((await read(page)).stats.nextCost.str).toBe(1);
    expect(await spendStat(page, 'str')).toBe(true);
    let s = await read(page);
    expect(s.stats.values.str).toBe(10);
    expect(s.stats.points).toBe(2);
    expect(s.stats.nextCost.str).toBe(2);
    expect(await spendStat(page, 'str')).toBe(true);
    s = await read(page);
    expect(s.stats.values.str).toBe(11);
    expect(s.stats.points).toBe(0);
  });

  test('AC-1: with 1 point a cost-2 raise is refused: values unchanged and spendStat returns false', async ({
    page,
  }) => {
    await openShipped(page, `${KNIGHT_URL}&level=2`);
    await setStats(page, { ...KNIGHT_BASE, str: 10 });
    const before = await read(page);
    expect(before.stats.points).toBe(1);
    expect(before.levelUp).not.toBeNull();
    expect(await spendStat(page, 'str')).toBe(false);
    const after = await read(page);
    expect(after.stats.values).toEqual(before.stats.values);
    expect(after.stats.points).toBe(1);
  });

  test('AC-1: a stat at 20 costs 3: refused with 2 points, accepted with 3', async ({ page }) => {
    await openShipped(page, `${KNIGHT_URL}&level=3`);
    await setStats(page, { ...KNIGHT_BASE, vit: 20 });
    expect((await read(page)).stats.points).toBe(2);
    expect((await read(page)).stats.nextCost.vit).toBe(3);
    expect(await spendStat(page, 'vit')).toBe(false);
    expect((await read(page)).stats.values.vit).toBe(20);

    await openShipped(page, `${KNIGHT_URL}&level=4`);
    await setStats(page, { ...KNIGHT_BASE, vit: 20 });
    expect((await read(page)).stats.points).toBe(3);
    expect(await spendStat(page, 'vit')).toBe(true);
    const s = await read(page);
    expect(s.stats.values.vit).toBe(21);
    expect(s.stats.points).toBe(0);
  });

  test('AC-1: ?level=N banks N - 1 points', async ({ page }) => {
    await openShipped(page, `${KNIGHT_URL}&level=12`);
    expect((await read(page)).stats.points).toBe(11);
  });

  test('AC-1: a stat at 99 cannot be raised and has no next cost', async ({ page }) => {
    await openShipped(page, `${KNIGHT_URL}&level=10`);
    await setStats(page, { ...KNIGHT_BASE, luk: 99 });
    expect((await read(page)).stats.nextCost.luk).toBeNull();
    expect(await spendStat(page, 'luk')).toBe(false);
    expect((await read(page)).stats.values.luk).toBe(99);
  });

  test('AC-1: spendStat throws Error with no level-up overlay and RangeError for an unknown id', async ({
    page,
  }) => {
    await openShipped(page);
    const noOverlay = await page.evaluate(() => {
      try {
        (window.__test as unknown as { spendStat(id: string): boolean }).spendStat('str');
        return 'none';
      } catch (error) {
        return (error as Error).name;
      }
    });
    expect(noOverlay).toBe('Error');

    await openShipped(page, `${KNIGHT_URL}&level=3`);
    const unknownId = await page.evaluate(() => {
      try {
        (window.__test as unknown as { spendStat(id: string): boolean }).spendStat('cha');
        return 'none';
      } catch (error) {
        return (error as Error).name;
      }
    });
    expect(unknownId).toBe('RangeError');
  });
});

test.describe('AC-2: the overlay row', () => {
  test('AC-2: the row has the 6 buttons in order STR AGI VIT INT DEX LUK, enabled with points', async ({
    page,
  }) => {
    await openShipped(page, `${KNIGHT_URL}&level=3`);
    const row = (await read(page)).levelUp!.stats!;
    expect(row.points).toBe(2);
    expect(row.buttons.map((button) => button.id)).toEqual([...STAT_IDS]);
    expect(row.buttons.map((button) => button.label)).toEqual([
      'STR 5',
      'AGI 2',
      'VIT 5',
      'INT 1',
      'DEX 2',
      'LUK 1',
    ]);
    for (const button of row.buttons) expect(button.enabled).toBe(true);
  });

  test('AC-2: with 2 points, key 5 then a click on VIT give STR +1, VIT +1, points 0; the overlay stays open; a card pick closes it and 0 points stay', async ({
    page,
  }) => {
    await openShipped(page, `${KNIGHT_URL}&level=3`);
    await pressKey(page, '5');
    let s = await read(page);
    expect(s.stats.values.str).toBe(6);
    expect(s.stats.points).toBe(1);
    expect(s.overlay).toBe('levelUp');

    await clickStat(page, 'vit');
    s = await read(page);
    expect(s.stats.values.vit).toBe(6);
    expect(s.stats.values.str).toBe(6);
    expect(s.stats.points).toBe(0);
    expect(s.overlay).toBe('levelUp');
    expect(s.levelUp).not.toBeNull();

    await pickUpgrade(page, 0);
    // ?level=3 queues one more overlay; it shows the same 0 points, all dimmed.
    s = await read(page);
    expect(s.stats.points).toBe(0);
    if (s.levelUp !== null) {
      expect(s.levelUp.stats!.points).toBe(0);
      for (const button of s.levelUp.stats!.buttons) expect(button.enabled).toBe(false);
    }
    await resolveAll(page);
    s = await read(page);
    expect(s.overlay).toBeNull();
    expect(s.stats.points).toBe(0);
    expect(s.stats.values.str).toBe(6);
    expect(s.stats.values.vit).toBe(6);
  });

  test('AC-2: spending one of two points does not close the overlay and the unspent point stays banked after a pick', async ({
    page,
  }) => {
    await openShipped(page);
    await grantXp(page, xpToNext(1) + xpToNext(2));
    await step(page, 100);
    expect((await read(page)).stats.points).toBe(2);
    await pressKey(page, '6'); // AGI
    expect((await read(page)).stats.points).toBe(1);
    expect((await read(page)).overlay).toBe('levelUp');
    await resolveAll(page);
    const s = await read(page);
    expect(s.overlay).toBeNull();
    expect(s.stats.points).toBe(1);
    expect(s.stats.values.agi).toBe(3);
  });

  test('AC-2: keys 5 6 7 8 9 0 raise STR AGI VIT INT DEX LUK in that order, one raise per press', async ({
    page,
  }) => {
    await openShipped(page, `${KNIGHT_URL}&level=8`); // 7 points
    for (const key of ['5', '6', '7', '8', '9', '0']) await pressKey(page, key);
    const s = await read(page);
    expect(s.stats.values).toEqual({ str: 6, agi: 3, vit: 6, int: 2, dex: 3, luk: 2 });
    expect(s.stats.points).toBe(1);
  });

  test('AC-2: with 0 points the 6 buttons are dimmed and keys 5-0 do nothing', async ({ page }) => {
    await openShipped(page);
    await grantXp(page, xpToNext(1));
    await step(page, 100);
    expect(await spendStat(page, 'int')).toBe(true);
    const spent = await read(page);
    expect(spent.stats.points).toBe(0);
    for (const button of spent.levelUp!.stats!.buttons) expect(button.enabled).toBe(false);
    for (const key of ['5', '6', '7', '8', '9', '0']) await pressKey(page, key);
    await clickStat(page, 'str');
    const after = await read(page);
    expect(after.stats.values).toEqual(spent.stats.values);
    expect(after.stats.points).toBe(0);
    expect(await spendStat(page, 'str')).toBe(false);
  });

  test('AC-2: a button that costs more than the points is dimmed and does nothing (STR 10 costs 2, 1 point)', async ({
    page,
  }) => {
    await openShipped(page, `${KNIGHT_URL}&level=2`);
    await setStats(page, { ...KNIGHT_BASE, str: 10 });
    const row = (await read(page)).levelUp!.stats!;
    expect(row.buttons.find((b) => b.id === 'str')!.enabled).toBe(false);
    expect(row.buttons.find((b) => b.id === 'agi')!.enabled).toBe(true);
    await pressKey(page, '5');
    await clickStat(page, 'str');
    const s = await read(page);
    expect(s.stats.values.str).toBe(10);
    expect(s.stats.points).toBe(1);
  });

  test('AC-2: a key replayed after the closing pick is ignored and throws nothing', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await openShipped(page);
    await grantXp(page, xpToNext(1));
    await step(page, 100);
    await pickUpgrade(page, 0);
    expect((await read(page)).overlay).toBeNull();
    await pressKey(page, '5');
    const s = await read(page);
    expect(s.stats.values.str).toBe(5);
    expect(s.stats.points).toBe(1);
    expect(errors).toEqual([]);
  });
});

test.describe('AC-3: every-class effects (Knight on neutral stats, one raise per stat)', () => {
  /** A Knight on all-1 stats with the level-up overlay open and 6 banked points. */
  async function openNeutral(page: Page): Promise<void> {
    await openShipped(page, `${KNIGHT_URL}&level=7`);
    await setStats(page, NEUTRAL_STATS);
    expect((await read(page)).stats.points).toBe(6);
    expect((await read(page)).stats.effects).toMatchObject({ damageBonus: 0, maxHpAdd: 0 });
  }
  const bash = async (page: Page) =>
    (await loadoutState(page)).skills.find((skill) => skill.id === 'bash')!;

  test('AC-3: STR +1: every skill gains 1.5 % damage (Bash, a physical skill, also the Knight 3 %)', async ({
    page,
  }) => {
    await openNeutral(page);
    const base = (await bash(page)).damage;
    expect(await spendStat(page, 'str')).toBe(true);
    const s = await read(page);
    expect(s.stats.effects.damageBonus).toBeCloseTo(0.015, 9);
    expect(s.stats.effects.physicalDamageBonus).toBeCloseTo(0.03, 9);
    // Additive: 1 + 0.015 + 0.03 (Knight physical), not multiplicative.
    expect((await bash(page)).damage / base).toBeCloseTo(1.045, 6);
  });

  test('AC-3: AGI +1: move speed x(1 + 0.015)', async ({ page }) => {
    await openNeutral(page);
    const base = (await loadoutState(page)).player!.speed;
    expect(await spendStat(page, 'agi')).toBe(true);
    expect((await read(page)).stats.effects.moveSpeedBonus).toBeCloseTo(0.015, 9);
    expect((await loadoutState(page)).player!.speed / base).toBeCloseTo(1.015, 6);
  });

  test('AC-3: VIT +1: max HP +6 and current HP +6, regen +0.1 HP/s', async ({ page }) => {
    await openNeutral(page);
    const before = (await read(page)).player!;
    expect(await spendStat(page, 'vit')).toBe(true);
    const s = await read(page);
    expect(s.player!.maxHp).toBeCloseTo(before.maxHp + 6, 6);
    expect(s.player!.hp).toBeCloseTo(before.hp + 6, 6);
    expect(s.stats.effects.maxHpAdd).toBeCloseTo(6, 9);
    expect(s.stats.effects.hpRegenAdd).toBeCloseTo(0.1, 9);
  });

  test('AC-3: DEX +1: every skill cooldown -1.5 %', async ({ page }) => {
    await openNeutral(page);
    const base = (await bash(page)).cooldownMs;
    expect(await spendStat(page, 'dex')).toBe(true);
    expect((await read(page)).stats.effects.cooldownReduction).toBeCloseTo(0.015, 9);
    expect((await bash(page)).cooldownMs / base).toBeCloseTo(0.985, 6);
  });

  test('AC-3: LUK +1: gem pickup radius +5 %', async ({ page }) => {
    await openNeutral(page);
    const base = (await loadoutState(page)).pickupRadius!;
    expect(await spendStat(page, 'luk')).toBe(true);
    expect((await read(page)).stats.effects.pickupRadiusBonus).toBeCloseTo(0.05, 9);
    expect((await loadoutState(page)).pickupRadius! / base).toBeCloseTo(1.05, 6);
  });

  test('AC-3: INT +1: effects.xpGainBonus is +2 %', async ({ page }) => {
    await openNeutral(page);
    expect(await spendStat(page, 'int')).toBe(true);
    expect((await read(page)).stats.effects.xpGainBonus).toBeCloseTo(0.02, 9);
  });

  test('AC-3: INT 6 (5 points): two 5-XP gems give 5 then 6, total 11 (the fraction carries)', async ({
    page,
  }) => {
    await openShipped(page, `${KNIGHT_URL}&level=10`);
    await setStats(page, NEUTRAL_STATS);
    for (let i = 0; i < 5; i++) expect(await spendStat(page, 'int')).toBe(true);
    expect((await read(page)).stats.values.int).toBe(6);
    expect((await read(page)).stats.effects.xpGainBonus).toBeCloseTo(0.1, 9);
    await resolveAll(page);
    await setPickup(page, true);
    const start = await read(page);
    expect(start.overlay).toBeNull();
    await dropGem(page, 0, 0, 5);
    await step(page, 100);
    const first = await read(page);
    expect(first.xp - start.xp).toBe(5);
    await dropGem(page, 0, 0, 5);
    await step(page, 100);
    const second = await read(page);
    expect(second.xp - first.xp).toBe(6);
  });

  test('AC-3: INT does not change grantXp or the start level (only gems are boosted)', async ({
    page,
  }) => {
    await openShipped(page, `${KNIGHT_URL}&level=10`);
    await setStats(page, { ...NEUTRAL_STATS, int: 11 });
    await resolveAll(page);
    const before = await read(page);
    await grantXp(page, 7);
    await step(page, FRAME_MS);
    expect((await read(page)).xp - before.xp).toBe(7);
  });

  test('AC-3: the effects combine additively with a passive (Peco Peco Ride L1 +5 % and AGI +1.5 %)', async ({
    page,
  }) => {
    await openShipped(page);
    await setStats(page, NEUTRAL_STATS);
    const base = (await loadoutState(page)).player!.speed;
    await setUpgradePool(page, ['bash']);
    await grantXp(page, xpToNext(1));
    await step(page, 100);
    expect(await spendStat(page, 'agi')).toBe(true);
    await pickUpgrade(page, 0);
    await takeUpgrade(page, 'pecoPecoRide');
    const speed = (await loadoutState(page)).player!.speed;
    // Peco Peco Ride adds its 5 % to the same multiplier: base x (1 + 0.05 + 0.015), not x1.05 x1.015.
    expect(speed / base).toBeCloseTo(1.065, 6);
  });
});

test.describe('AC-4: Knight bonuses', () => {
  test('AC-4: at base stats Bash damage is neutral damage x (1 + 0.18), max HP is 164, speed x1.015', async ({
    page,
  }) => {
    await openShipped(page);
    const shipped = await loadoutState(page);
    expect(shipped.player!.maxHp).toBe(164);
    expect((await read(page)).stats.values).toEqual(KNIGHT_BASE);
    const shippedBash = shipped.skills.find((skill) => skill.id === 'bash')!;
    await setStats(page, NEUTRAL_STATS);
    const neutral = await loadoutState(page);
    const neutralBash = neutral.skills.find((skill) => skill.id === 'bash')!;
    expect(shippedBash.damage / neutralBash.damage).toBeCloseTo(1.18, 6);
    expect(shipped.player!.speed / neutral.player!.speed).toBeCloseTo(1.015, 6);
    // +24 max HP over the neutral Knight.
    expect(shipped.player!.maxHp - neutral.player!.maxHp).toBeCloseTo(24, 6);
  });

  test('AC-4: the shipped effects are +0.06 damage, +0.12 physical, +24 HP, +0.4 HP/s, cut 1.2, -1.5 % cooldown', async ({
    page,
  }) => {
    await openShipped(page);
    const { effects, enabled } = (await read(page)).stats;
    expect(enabled).toBe(true);
    expect(effects.damageBonus).toBeCloseTo(0.06, 9);
    expect(effects.physicalDamageBonus).toBeCloseTo(0.12, 9);
    expect(effects.maxHpAdd).toBeCloseTo(24, 9);
    expect(effects.hpRegenAdd).toBeCloseTo(0.4, 9);
    expect(effects.contactDamageCut).toBeCloseTo(1.2, 9);
    expect(effects.cooldownReduction).toBeCloseTo(0.015, 9);
    expect(effects.moveSpeedBonus).toBeCloseTo(0.015, 9);
  });

  test('AC-4: a walker contact hit (8) deals 8 x 0.75 - 1.2 = 4.8', async ({ page }) => {
    await openShipped(page);
    await setSkillOn(page, false, 'bash');
    await page.evaluate(() =>
      (window.__test as unknown as { setInvincible(on: boolean): void }).setInvincible(false),
    );
    const full = (await read(page)).player!.maxHp;
    await spawnRootedAt(page, [{ type: 'walker', x: 0, y: 0 }]);
    const hit = await stepUntilState(page, (s) => s.player!.hp < full - 1e-6, 400);
    // One frame of regen (+0.4 HP/s) is tolerated.
    expect(full - hit.player!.hp).toBeCloseTo(4.8, 1);
  });

  test('AC-4: with VIT 40 the walker contact hit deals 1 (the floor)', async ({ page }) => {
    await openShipped(page);
    await setSkillOn(page, false, 'bash');
    await setStats(page, { ...KNIGHT_BASE, vit: 40 });
    await page.evaluate(() =>
      (window.__test as unknown as { setInvincible(on: boolean): void }).setInvincible(false),
    );
    const full = (await read(page)).player!.maxHp;
    expect(full).toBeCloseTo(140 + 6 * 39 + 4 * 20, 6); // Knight class 140 HP + 39 VIT points + 4 steps of 20
    await spawnRootedAt(page, [{ type: 'walker', x: 0, y: 0 }]);
    const hit = await stepUntilState(page, (s) => s.player!.hp < full - 1e-6, 400);
    // Floor 1; a frame of VIT-40 regen (3.9+ HP/s) is below 0.1.
    expect(full - hit.player!.hp).toBeGreaterThan(0.85);
    expect(full - hit.player!.hp).toBeLessThan(1.1);
  });

  test('AC-4: Death Bound still reflects the raw hit (5 x 8 = 40) with VIT 40, while the Knight loses only 1', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await openEvolved(page, {
      ids: ['counterAttack', 'hpRecovery'],
      picks: ['deathBound'],
      mortal: true,
    });
    await setStats(page, { ...KNIGHT_BASE, vit: 40 });
    await spawnRootedAt(page, [
      { type: 'walker', x: 0, y: 0 },
      { type: 'walker', x: 80, y: 0, hp: 1000 },
    ]);
    const full = (await unionState(page)).player!.maxHp;
    const hit = await stepUntilState(page, (s) => s.player!.hp < full - 1e-6, 400);
    expect(procCount(hit, 'reflects')).toBe(1);
    expect(1000 - hpAtX(hit, 80)).toBeCloseTo(40, 6);
    expect(full - hit.player!.hp).toBeLessThan(1.1);
  });
});

test.describe('AC-5: the Wizard is unchanged', () => {
  test('AC-5: Wizard: stats disabled, no points banked, no stat row, setStats ignored', async ({
    page,
  }) => {
    await open(page, '?test=1&seed=1');
    let s = await read(page);
    expect(s.stats.enabled).toBe(false);
    expect(s.stats.points).toBe(0);
    await setStats(page, KNIGHT_BASE);
    expect((await read(page)).stats.enabled).toBe(false);
    await grantXp(page, xpToNext(1));
    await step(page, 100);
    s = await read(page);
    expect(s.overlay).toBe('levelUp');
    expect(s.levelUp!.stats).toBeNull();
    expect(s.stats.points).toBe(0);
  });

  test('AC-5: Wizard: keys 5-0 on the overlay do nothing and spendStat does not spend', async ({
    page,
  }) => {
    await open(page, '?test=1&seed=1');
    await grantXp(page, xpToNext(1));
    await step(page, 100);
    const before = await read(page);
    for (const key of ['5', '6', '7', '8', '9', '0']) await pressKey(page, key);
    expect((await read(page)).levelUp!.choices).toEqual(before.levelUp!.choices);
    expect(await spendStat(page, 'str')).toBe(false);
    expect((await read(page)).stats.points).toBe(0);
  });

  test('AC-5: Wizard seed 1, 60 s, card 0 at every level-up matches the pre-slice snapshot (kills, level, HP, XP)', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await open(page, '?test=1&seed=1', false);
    for (let tick = 0; tick < 600; tick++) {
      await step(page, 100);
      for (let guard = 0; guard < 10 && (await read(page)).overlay === 'levelUp'; guard++) {
        await pickUpgrade(page, 0);
      }
    }
    const s = await read(page);
    // Recorded on commit 760a7ab (pre-slice main): 600 x step(100), pickUpgrade(0) at each level-up.
    expect(s.elapsedMs).toBe(59917);
    expect(s.kills).toBe(62);
    expect(s.level).toBe(3);
    expect(s.xp).toBe(1);
    expect(s.xpToNext).toBe(25);
    expect(s.player!.hp).toBe(80);
    expect(s.player!.maxHp).toBe(100);
  });
});

test.describe('AC-6: the pause view', () => {
  test('AC-6: Knight with STR 7 and 2 banked points: Esc shows the 6 stats, Points: 2 and the STR effect line', async ({
    page,
  }) => {
    await openShipped(page, `${KNIGHT_URL}&level=3`);
    await setStats(page, { ...KNIGHT_BASE, str: 7 });
    await resolveAll(page);
    await step(page, FRAME_MS); // an Esc sent before any step after the closing pick is dropped
    expect((await read(page)).stats.points).toBe(2);
    await pressKey(page, 'Escape');
    const s = await read(page);
    expect(s.overlay).toBe('pause');
    const lines = s.pause!.stats!;
    expect(lines).toContain('Points: 2');
    expect(lines).toContain('STR 7  +9% damage, +18% physical, +12% knockback, +12% melee area');
    for (const label of ['STR 7', 'AGI 2', 'VIT 5', 'INT 1', 'DEX 2', 'LUK 1']) {
      expect(lines.filter((line) => line.startsWith(label))).toHaveLength(1);
    }
    expect(lines).toContain('AGI 2  +1.5% speed');
    expect(lines).toContain('VIT 5  +24 HP, +0.4 HP/s, -1.2 hit damage');
    expect(lines).toContain('INT 1  +0% XP, +0% durations');
    expect(lines).toContain('DEX 2  -1.5% cooldowns');
    expect(lines).toContain('LUK 1  +0% pickup, +0% crit');
  });

  test('AC-6: the pause view is read-only: keys 5-0 and spendStat do nothing while paused', async ({
    page,
  }) => {
    await openShipped(page, `${KNIGHT_URL}&level=2`);
    await resolveAll(page);
    await step(page, FRAME_MS); // an Esc sent before any step after the closing pick is dropped
    await pressKey(page, 'Escape');
    for (const key of ['5', '6', '7', '8', '9', '0']) await pressKey(page, key);
    const s = await read(page);
    expect(s.stats.values).toEqual(KNIGHT_BASE);
    expect(s.stats.points).toBe(1);
    await expect(spendStat(page, 'str')).rejects.toThrow();
  });

  test('AC-6: the pause view lists updated totals after a raise', async ({ page }) => {
    await openShipped(page, `${KNIGHT_URL}&level=2`);
    await spendStat(page, 'str');
    await resolveAll(page);
    await step(page, FRAME_MS); // an Esc sent before any step after the closing pick is dropped
    await pressKey(page, 'Escape');
    const lines = (await read(page)).pause!.stats!;
    expect(lines).toContain('Points: 0');
    expect(lines).toContain('STR 6  +7.5% damage, +15% physical, +10% knockback, +10% melee area');
  });

  test('AC-6: Wizard pause overlay has no stats lines', async ({ page }) => {
    await open(page, '?test=1&seed=1');
    await pressKey(page, 'Escape');
    const s = await read(page);
    expect(s.overlay).toBe('pause');
    expect(s.pause === null || s.pause.stats === null).toBe(true);
  });
});
