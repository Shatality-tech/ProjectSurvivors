import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import {
  grantXp,
  pickUpgrade,
  setInvincible,
  setSkills,
  setUpgradePool,
  step,
} from './helpers/runHooks';
import { openClass } from './helpers/bash';
import { setSkillOn, takeUpgradeTimes } from './helpers/loadout';
import { restartWithEnter } from './helpers/castLooks';
import { FRAME_MS } from './helpers/knightKit';

// Slice 19g AC-1..AC-3. Common setup: ?test=1&seed=1&class=knight, spawning off, pickup off,
// invincible, grantXp to open a level-up (openClass does the setup).

interface Choice {
  id: string;
  level: number;
}
interface ControlButton {
  label: string;
  enabled: boolean;
}
interface ControlsState {
  rerolls: number;
  banishes: number;
  banished: string[];
  banishArmed: boolean;
  controls: { reroll: ControlButton; banish: ControlButton } | null;
}
interface RbState {
  level: number;
  xp: number;
  xpToNext: number;
  overlay: 'levelUp' | 'pause' | null;
  evolutions: string[];
  skills: { id: string; level: number; cooldownMs: number }[];
  gameOver: unknown;
  levelUp: ({ choices: Choice[]; evolution: string | null } & ControlsState) | null;
}
interface RbApi {
  rerollUpgrades(): boolean;
  banishUpgrade(index: number): boolean;
}

const read = (page: Page): Promise<RbState> =>
  page.evaluate(() => window.__test!.state() as unknown as RbState);
const reroll = (page: Page): Promise<boolean> =>
  page.evaluate(() => (window.__test as unknown as RbApi).rerollUpgrades());
const banish = (page: Page, index: number): Promise<boolean> =>
  page.evaluate((i) => (window.__test as unknown as RbApi).banishUpgrade(i), index);
/** Name of what the call throws, or 'none'. */
const banishErrorName = (page: Page, index: number): Promise<string> =>
  page.evaluate((i) => {
    try {
      (window.__test as unknown as RbApi).banishUpgrade(i);
      return 'none';
    } catch (error) {
      return (error as Error).name;
    }
  }, index);

/** Gains the next level, steps so the overlay opens and returns the open state. */
async function openNextLevelUp(page: Page): Promise<RbState> {
  const progress = await read(page);
  await grantXp(page, progress.xpToNext - progress.xp);
  await step(page, 100);
  const s = await read(page);
  expect(s.levelUp, 'level-up open').not.toBeNull();
  return s;
}
const ids = (s: RbState): string[] => s.levelUp!.choices.map((choice) => choice.id);
const key = async (page: Page, name: string): Promise<void> => {
  await page.keyboard.press(name);
  await step(page, FRAME_MS);
};

test('AC-1: reroll redraws the 3 cards, spends one reroll and keeps evolution and the pending level-up', async ({
  page,
}) => {
  await openClass(page, 'knight');
  const progress = await read(page);
  await grantXp(page, progress.xpToNext - progress.xp + 200); // several level-ups queued
  await step(page, 100);
  const before = await read(page);
  expect(before.levelUp!.rerolls).toBe(3);
  expect(await reroll(page)).toBe(true);
  const after = await read(page);
  expect(after.levelUp!.rerolls).toBe(2);
  expect(after.levelUp!.choices).toHaveLength(3);
  expect(after.levelUp!.choices).not.toEqual(before.levelUp!.choices);
  expect(after.levelUp!.evolution).toBe(before.levelUp!.evolution);
  expect(after.level).toBe(before.level);
  expect(after.overlay).toBe('levelUp');
  // Pending count unchanged: resolving this card opens the next level-up, which is still pending.
  await pickUpgrade(page, 0);
  expect((await read(page)).levelUp).not.toBeNull();
});

test('AC-1: the same seed gives the same rerolled cards (deterministic)', async ({ page }) => {
  await openClass(page, 'knight');
  await openNextLevelUp(page);
  await reroll(page);
  const first = (await read(page)).levelUp!.choices;
  await page.reload();
  await page.waitForFunction(() => window.__test?.ready === true);
  await page.evaluate(() => {
    const api = window.__test as unknown as {
      setSpawning(on: boolean): void;
      setPickup(on: boolean): void;
    };
    api.setSpawning(false);
    api.setPickup(false);
  });
  await setInvincible(page, true);
  await openNextLevelUp(page);
  await reroll(page);
  expect((await read(page)).levelUp!.choices).toEqual(first);
});

test('AC-1: after 3 rerolls the count is 0 and a 4th call changes nothing (cards and RNG)', async ({
  page,
  context,
}) => {
  async function runWith(target: Page, extraFourth: boolean): Promise<Choice[]> {
    await openClass(target, 'knight');
    await openNextLevelUp(target);
    for (let i = 0; i < 3; i++) expect(await reroll(target)).toBe(true);
    const spent = await read(target);
    expect(spent.levelUp!.rerolls).toBe(0);
    if (extraFourth) {
      expect(await reroll(target)).toBe(false);
      const after = await read(target);
      expect(after.levelUp!.choices).toEqual(spent.levelUp!.choices);
      expect(after.levelUp!.rerolls).toBe(0);
    }
    await pickUpgrade(target, 0);
    await step(target, 100);
    return (await openNextLevelUp(target)).levelUp!.choices;
  }
  const withFourth = await runWith(page, true);
  const second = await context.newPage();
  const withoutFourth = await runWith(second, false);
  expect(withFourth).toEqual(withoutFourth);
});

test('AC-1: counts carry into the next level-up', async ({ page }) => {
  await openClass(page, 'knight');
  await openNextLevelUp(page);
  await reroll(page);
  await banish(page, 0);
  await pickUpgrade(page, 0);
  await step(page, 100);
  const next = await openNextLevelUp(page);
  expect(next.levelUp!.rerolls).toBe(2);
  expect(next.levelUp!.banishes).toBe(1);
});

test('AC-1: after a restart the counts are 3 and 2 again and nothing is banished', async ({
  page,
}) => {
  await openClass(page, 'knight', false); // mortal
  await openNextLevelUp(page);
  await reroll(page);
  await banish(page, 0);
  await pickUpgrade(page, 0);
  await step(page, 100);
  await setSkills(page, false);
  await page.evaluate(() =>
    (
      window.__test as unknown as {
        spawn(t: string, n: number, at: { x: number; y: number }): number;
      }
    ).spawn('walker', 1, { x: 0, y: 0 }),
  );
  for (let i = 0; i < 120 && (await read(page)).gameOver === null; i++) await step(page, 1000);
  expect((await read(page)).gameOver).not.toBeNull();
  await restartWithEnter(page);
  await setInvincible(page, true);
  await page.evaluate(() =>
    (window.__test as unknown as { setSpawning(on: boolean): void }).setSpawning(false),
  );
  const open = await openNextLevelUp(page);
  expect(open.levelUp!.rerolls).toBe(3);
  expect(open.levelUp!.banishes).toBe(2);
  expect(open.levelUp!.banished).toEqual([]);
});

test('AC-1: rerollUpgrades with no level-up open throws', async ({ page }) => {
  await openClass(page, 'knight');
  const threw = await page.evaluate(() => {
    try {
      (window.__test as unknown as RbApi).rerollUpgrades();
      return false;
    } catch {
      return true;
    }
  });
  expect(threw).toBe(true);
});

test('AC-2: banish replaces only that card; X is recorded and the others stay', async ({
  page,
}) => {
  await openClass(page, 'knight');
  const before = await openNextLevelUp(page);
  const [c0, c1, c2] = before.levelUp!.choices;
  expect(c0!.id).not.toBe('heal');
  expect(await banish(page, 0)).toBe(true);
  const after = await read(page);
  expect(after.levelUp!.banished).toEqual([c0!.id]);
  expect(after.levelUp!.banishes).toBe(1);
  expect(after.levelUp!.choices[1]).toEqual(c1);
  expect(after.levelUp!.choices[2]).toEqual(c2);
  const replacement = after.levelUp!.choices[0]!;
  expect(replacement.id).not.toBe(c0!.id);
  if (replacement.id !== 'heal') {
    expect([c1!.id, c2!.id]).not.toContain(replacement.id);
  }
  expect(after.level).toBe(before.level);
  expect(after.overlay).toBe('levelUp');
});

test('AC-2: the banished entry never appears again over 20 level-ups', async ({ page }) => {
  await openClass(page, 'knight');
  const first = await openNextLevelUp(page);
  const banishedId = first.levelUp!.choices[0]!.id;
  expect(await banish(page, 0)).toBe(true);
  await pickUpgrade(page, 1);
  await step(page, 100);
  for (let round = 0; round < 20; round++) {
    const s = await openNextLevelUp(page);
    expect(ids(s), `round ${round}`).not.toContain(banishedId);
    expect(s.levelUp!.evolution, `round ${round}`).not.toBe(banishedId);
    await pickUpgrade(page, 0);
    await step(page, 100);
  }
});

test('AC-2: banishing a Heal card, index 3 or with 0 banishes left returns false and changes nothing', async ({
  page,
}) => {
  await openClass(page, 'knight');
  await setUpgradePool(page, ['swordMastery']); // one real card, two Heals
  const open = await openNextLevelUp(page);
  const healIndex = open.levelUp!.choices.findIndex((choice) => choice.id === 'heal');
  expect(healIndex).toBeGreaterThanOrEqual(0);
  expect(await banish(page, healIndex)).toBe(false);
  expect(await banish(page, 3)).toBe(false);
  let s = await read(page);
  expect(s.levelUp!.choices).toEqual(open.levelUp!.choices);
  expect(s.levelUp!.banishes).toBe(2);
  expect(s.levelUp!.banished).toEqual([]);

  // Spend both banishes, then a third attempt does nothing.
  await setUpgradePool(page, null);
  await pickUpgrade(page, 0);
  await step(page, 100);
  await openNextLevelUp(page);
  expect(await banish(page, 0)).toBe(true);
  expect(await banish(page, 0)).toBe(true);
  const spent = await read(page);
  expect(spent.levelUp!.banishes).toBe(0);
  expect(await banish(page, 0)).toBe(false);
  s = await read(page);
  expect(s.levelUp!.choices).toEqual(spent.levelUp!.choices);
  expect(s.levelUp!.banished).toEqual(spent.levelUp!.banished);
});

test('AC-2: a non-integer or out-of-range index throws RangeError and changes nothing', async ({
  page,
}) => {
  await openClass(page, 'knight');
  const open = await openNextLevelUp(page);
  for (const bad of [1.5, -1, 4, Number.NaN]) {
    expect(await banishErrorName(page, bad), `index ${bad}`).toBe('RangeError');
  }
  const after = await read(page);
  expect(after.levelUp!.choices).toEqual(open.levelUp!.choices);
  expect(after.levelUp!.banishes).toBe(2);
});

test('AC-2: banishUpgrade with no level-up open throws', async ({ page }) => {
  await openClass(page, 'knight');
  expect(await banishErrorName(page, 0)).not.toBe('none');
});

test('AC-2: with only one entry on offer, banishing it leaves a Heal in its place', async ({
  page,
}) => {
  await openClass(page, 'knight');
  await setUpgradePool(page, ['swordMastery']);
  const open = await openNextLevelUp(page);
  const index = open.levelUp!.choices.findIndex((choice) => choice.id === 'swordMastery');
  expect(await banish(page, index)).toBe(true);
  const after = await read(page);
  expect(after.levelUp!.choices[index]).toEqual({ id: 'heal', level: 0 });
  expect(after.levelUp!.banished).toEqual(['swordMastery']);
});

test('AC-2: banishing an owned skill keeps its level and it stays in the loadout', async ({
  page,
}) => {
  await openClass(page, 'knight');
  const startBash = (await read(page)).skills.find((skill) => skill.id === 'bash')!;
  await setUpgradePool(page, ['bash']);
  const open = await openNextLevelUp(page);
  const index = open.levelUp!.choices.findIndex((choice) => choice.id === 'bash');
  expect(index).toBeGreaterThanOrEqual(0);
  expect(await banish(page, index)).toBe(true);
  await pickUpgrade(page, 0);
  await step(page, 100);
  const bash = (await read(page)).skills.find((skill) => skill.id === 'bash');
  expect(bash).toBeDefined();
  expect(bash!.level).toBe(startBash.level);
  expect(bash!.cooldownMs).toBe(startBash.cooldownMs);
  // It never levels again.
  await setUpgradePool(page, null);
  for (let round = 0; round < 10; round++) {
    const s = await openNextLevelUp(page);
    expect(ids(s)).not.toContain('bash');
    await pickUpgrade(page, 0);
    await step(page, 100);
  }
  expect((await read(page)).skills.find((skill) => skill.id === 'bash')!.level).toBe(
    startBash.level,
  );
});

test('AC-3: key R rerolls', async ({ page }) => {
  await openClass(page, 'knight');
  const before = await openNextLevelUp(page);
  await key(page, 'r');
  const after = await read(page);
  expect(after.levelUp!.rerolls).toBe(2);
  expect(after.levelUp!.choices).not.toEqual(before.levelUp!.choices);
  expect(after.overlay).toBe('levelUp');
});

test('AC-3: R at 0 rerolls does nothing', async ({ page }) => {
  await openClass(page, 'knight');
  await openNextLevelUp(page);
  for (let i = 0; i < 3; i++) await reroll(page);
  const spent = await read(page);
  await key(page, 'r');
  const after = await read(page);
  expect(after.levelUp!.rerolls).toBe(0);
  expect(after.levelUp!.choices).toEqual(spent.levelUp!.choices);
});

test('AC-3: B arms banish, then key 2 banishes card 1 (not picked) and disarms', async ({
  page,
}) => {
  await openClass(page, 'knight');
  const before = await openNextLevelUp(page);
  await key(page, 'b');
  expect((await read(page)).levelUp!.banishArmed).toBe(true);
  await key(page, '2');
  const after = await read(page);
  expect(after.levelUp).not.toBeNull();
  expect(after.overlay).toBe('levelUp');
  expect(after.level).toBe(before.level);
  expect(after.levelUp!.banishArmed).toBe(false);
  expect(after.levelUp!.banishes).toBe(1);
  expect(after.levelUp!.banished).toEqual([before.levelUp!.choices[1]!.id]);
  expect(after.levelUp!.choices[0]).toEqual(before.levelUp!.choices[0]);
  expect(after.levelUp!.choices[2]).toEqual(before.levelUp!.choices[2]);
  // Nothing was picked: the owned levels are unchanged.
  expect(after.skills).toEqual(before.skills);
});

test('AC-3: with banish not armed key 2 picks the card as before', async ({ page }) => {
  await openClass(page, 'knight');
  const before = await openNextLevelUp(page);
  await key(page, '2');
  const after = await read(page);
  expect(after.levelUp).toBeNull();
  expect(after.level).toBe(before.level);
});

test('AC-3: B then B disarms without spending', async ({ page }) => {
  await openClass(page, 'knight');
  await openNextLevelUp(page);
  await key(page, 'b');
  await key(page, 'b');
  const s = await read(page);
  expect(s.levelUp!.banishArmed).toBe(false);
  expect(s.levelUp!.banishes).toBe(2);
  expect(s.levelUp!.banished).toEqual([]);
});

test('AC-3: B at 0 banishes does not arm', async ({ page }) => {
  await openClass(page, 'knight');
  await openNextLevelUp(page);
  await banish(page, 0);
  await banish(page, 0);
  await key(page, 'b');
  expect((await read(page)).levelUp!.banishArmed).toBe(false);
});

test('AC-3: a held key repeats nothing (R held rerolls once)', async ({ page }) => {
  await openClass(page, 'knight');
  await openNextLevelUp(page);
  await page.keyboard.down('r');
  await page.keyboard.down('r'); // auto-repeat (the key is still down)
  await page.keyboard.down('r');
  await step(page, FRAME_MS * 3);
  await page.keyboard.up('r');
  expect((await read(page)).levelUp!.rerolls).toBe(2);
});

test('AC-3: controls report both labels and enabled flags; 0 left is disabled', async ({
  page,
}) => {
  await openClass(page, 'knight');
  const open = await openNextLevelUp(page);
  expect(open.levelUp!.controls).toEqual({
    reroll: { label: '[R] Reroll (3)', enabled: true },
    banish: { label: '[B] Banish (2)', enabled: true },
  });
  for (let i = 0; i < 3; i++) await reroll(page);
  await banish(page, 0);
  await banish(page, 0);
  await step(page, FRAME_MS);
  const spent = await read(page);
  expect(spent.levelUp!.controls).toEqual({
    reroll: { label: '[R] Reroll (0)', enabled: false },
    banish: { label: '[B] Banish (0)', enabled: false },
  });
});

test('AC-3: levelUp is null (no controls) once the overlay is closed', async ({ page }) => {
  await openClass(page, 'knight');
  await openNextLevelUp(page);
  await pickUpgrade(page, 0);
  await step(page, 100);
  expect((await read(page)).levelUp).toBeNull();
});

test('AC-3: key 4 while armed with an evolution card on screen does nothing', async ({ page }) => {
  await openClass(page, 'knight');
  await setSkillOn(page, false, 'bash');
  await takeUpgradeTimes(page, 'hpRecovery', 5);
  await takeUpgradeTimes(page, 'swordMastery', 5);
  await step(page, 100);
  await setUpgradePool(page, null);
  const open = await openNextLevelUp(page);
  expect(open.levelUp!.evolution).toBe('tensionRelax');
  await key(page, 'b');
  expect((await read(page)).levelUp!.banishArmed).toBe(true);
  await key(page, '4');
  const after = await read(page);
  expect(after.levelUp).not.toBeNull();
  expect(after.levelUp!.banishArmed).toBe(true);
  expect(after.levelUp!.banishes).toBe(2);
  expect(after.levelUp!.choices).toEqual(open.levelUp!.choices);
  expect(after.levelUp!.evolution).toBe('tensionRelax');
  expect(after.evolutions).toEqual([]);
});

// Slice 19g review regressions (AC-3).

test('AC-3: with 0 rerolls left, R then 1 in the same frame still picks card 0', async ({
  page,
}) => {
  await openClass(page, 'knight');
  await openNextLevelUp(page);
  for (let i = 0; i < 3; i++) await reroll(page);
  await page.keyboard.press('r');
  await page.keyboard.press('1');
  await step(page, FRAME_MS);
  expect((await read(page)).levelUp).toBeNull();
});

test('AC-3: a reroll while banish is armed disarms it', async ({ page }) => {
  await openClass(page, 'knight');
  await openNextLevelUp(page);
  await key(page, 'b');
  expect((await read(page)).levelUp!.banishArmed).toBe(true);
  await key(page, 'r');
  const s = await read(page);
  expect(s.levelUp!.rerolls).toBe(2);
  expect(s.levelUp!.banishArmed).toBe(false);
});

test('AC-3: B does not arm when all 3 normal cards are Heal', async ({ page }) => {
  await openClass(page, 'knight');
  await setUpgradePool(page, []); // assumed: an empty pool offers only Heal
  const open = await openNextLevelUp(page);
  expect(ids(open)).toEqual(['heal', 'heal', 'heal']);
  await key(page, 'b');
  expect((await read(page)).levelUp!.banishArmed).toBe(false);
});
