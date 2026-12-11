import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { grantXp, pickUpgrade, setUpgradePool, step } from './helpers/runHooks';
import { openClass } from './helpers/bash';
import { takeUpgrade, takeUpgradeTimes } from './helpers/loadout';
import { pickEvolution } from './helpers/union';

// Slice 42c (docs/slices/42c-slot-caps-hud-skill-list.md): 4 active + 4 passive slot caps and the
// HUD skill list. Setup: ?test=1&seed=1&class=knight, spawning off, pickup off, invincible
// (openClass). The starting skill (Bash) and the evolution that takes its slot are free.

interface Slots {
  used: number;
  cap: number;
}
interface CapState {
  xp: number;
  xpToNext: number;
  evolutions: string[];
  levelUp: { choices: { id: string; level: number }[]; evolution: string | null } | null;
  hud: {
    skills: string[];
    passives: string[];
    activeSlots: Slots;
    passiveSlots: Slots;
  } | null;
}
interface RerollBanishApi {
  rerollUpgrades(): boolean;
  banishUpgrade(index: number): boolean;
}

const read = (page: Page): Promise<CapState> =>
  page.evaluate(() => window.__test!.state() as unknown as CapState);
const hudOf = async (page: Page) => (await read(page)).hud!;
const reroll = (page: Page) =>
  page.evaluate(() => (window.__test as unknown as RerollBanishApi).rerollUpgrades());
const banish = (page: Page, index: number) =>
  page.evaluate((i) => (window.__test as unknown as RerollBanishApi).banishUpgrade(i), index);

const KNIGHT_ACTIVES = [
  'magnumBreak',
  'provoke',
  'endure',
  'pierce',
  'bowlingBash',
  'brandishSpear',
  'spearBoomerang',
  'counterAttack',
];
const KNIGHT_PASSIVES = [
  'swordMastery',
  'hpRecovery',
  'spearMastery',
  'pecoPecoRide',
  'twoHandQuicken',
];

/** Takes each id once (Lv 1) in order. */
async function takeEach(page: Page, ids: readonly string[]): Promise<void> {
  for (const id of ids) await takeUpgrade(page, id);
}

/** Grants the XP for the next level and steps so the overlay opens; returns the card ids. */
async function openAndCards(page: Page): Promise<string[]> {
  const before = await read(page);
  await grantXp(page, before.xpToNext - before.xp);
  await step(page, 100);
  const open = await read(page);
  expect(open.levelUp, 'level-up open').not.toBeNull();
  return open.levelUp!.choices.map((choice) => choice.id);
}

/** Closes an open level-up by picking its first card (the run resumes). */
async function closeLevelUp(page: Page): Promise<void> {
  await pickUpgrade(page, 0);
  await step(page, 100);
}

test.describe('AC-1: active cap', () => {
  test('AC-1: a fresh Knight uses 0 of 4 active and 0 of 4 passive slots', async ({ page }) => {
    await openClass(page, 'knight');
    const hud = await hudOf(page);
    expect(hud.activeSlots).toEqual({ used: 0, cap: 4 });
    expect(hud.passiveSlots).toEqual({ used: 0, cap: 4 });
  });

  test('AC-1: with Bash + 4 others no unowned skill is offered on a roll, a reroll or a banish replacement', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    const owned = KNIGHT_ACTIVES.slice(0, 4);
    await takeEach(page, owned);
    expect((await hudOf(page)).activeSlots).toEqual({ used: 4, cap: 4 });
    // Owned (5) + 4 unowned candidates: only owned ones may show up.
    await setUpgradePool(page, ['bash', ...KNIGHT_ACTIVES]);
    const unowned = KNIGHT_ACTIVES.slice(4);
    const rolled = await openAndCards(page);
    for (const id of rolled) expect(unowned).not.toContain(id);
    for (let i = 0; i < 3; i++) {
      expect(await reroll(page)).toBe(true);
      const cards = (await read(page)).levelUp!.choices.map((choice) => choice.id);
      for (const id of cards) expect(unowned).not.toContain(id);
    }
    expect(await banish(page, 0)).toBe(true);
    const afterBanish = (await read(page)).levelUp!.choices.map((choice) => choice.id);
    for (const id of afterBanish) expect(unowned).not.toContain(id);
  });

  test('AC-1: at 4 used a pool of only an unowned skill gives three Heal cards', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await takeEach(page, KNIGHT_ACTIVES.slice(0, 4));
    await setUpgradePool(page, ['bowlingBash']);
    expect(await openAndCards(page)).toEqual(['heal', 'heal', 'heal']);
    expect(await reroll(page)).toBe(true);
    expect((await read(page)).levelUp!.choices.map((choice) => choice.id)).toEqual([
      'heal',
      'heal',
      'heal',
    ]);
  });

  test('AC-1: at 4 used upgrades of owned skills are still offered (below Lv 5)', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await takeEach(page, KNIGHT_ACTIVES.slice(0, 4));
    await setUpgradePool(page, ['pierce']);
    const cards = await openAndCards(page);
    expect(cards).toContain('pierce');
  });

  test('AC-1: with Bash + 3 others a new skill can still be offered, and taking it fills the 4th slot', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await takeEach(page, KNIGHT_ACTIVES.slice(0, 3));
    expect((await hudOf(page)).activeSlots).toEqual({ used: 3, cap: 4 });
    await takeUpgrade(page, 'pierce'); // takeUpgrade fails if the card is not offered
    await step(page, 100);
    expect((await hudOf(page)).activeSlots).toEqual({ used: 4, cap: 4 });
  });

  test('AC-1: the cap does not depend on the pool: the full pool never yields a 5th skill over 10 level-ups', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await takeEach(page, KNIGHT_ACTIVES.slice(0, 4));
    await setUpgradePool(page, null);
    const unowned = KNIGHT_ACTIVES.slice(4);
    for (let i = 0; i < 10; i++) {
      const cards = await openAndCards(page);
      for (const id of cards) expect(unowned).not.toContain(id);
      await closeLevelUp(page);
    }
    expect((await hudOf(page)).activeSlots.used).toBe(4);
  });
});

test.describe('AC-2: passive cap', () => {
  test('AC-2: with 4 of the 5 Knight passives the 5th is never offered (roll, reroll, banish); owned ones can be', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await takeEach(page, KNIGHT_PASSIVES.slice(0, 4));
    expect((await hudOf(page)).passiveSlots).toEqual({ used: 4, cap: 4 });
    await setUpgradePool(page, KNIGHT_PASSIVES);
    const rolled = await openAndCards(page);
    expect(rolled).not.toContain('twoHandQuicken');
    for (let i = 0; i < 3; i++) {
      expect(await reroll(page)).toBe(true);
      const cards = (await read(page)).levelUp!.choices.map((choice) => choice.id);
      expect(cards).not.toContain('twoHandQuicken');
    }
    expect(await banish(page, 0)).toBe(true);
    expect((await read(page)).levelUp!.choices.map((choice) => choice.id)).not.toContain(
      'twoHandQuicken',
    );
  });

  test('AC-2: at 4 passives a pool of only the 5th passive gives three Heal cards', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await takeEach(page, KNIGHT_PASSIVES.slice(0, 4));
    await setUpgradePool(page, ['twoHandQuicken']);
    expect(await openAndCards(page)).toEqual(['heal', 'heal', 'heal']);
  });

  test('AC-2: at 4 passives an upgrade of an owned passive is still offered', async ({ page }) => {
    await openClass(page, 'knight');
    await takeEach(page, KNIGHT_PASSIVES.slice(0, 4));
    await setUpgradePool(page, ['swordMastery']);
    expect(await openAndCards(page)).toContain('swordMastery');
  });

  test('AC-2: with 3 passives owned the 4th and the 5th can both be offered', async ({ page }) => {
    await openClass(page, 'knight');
    await takeEach(page, KNIGHT_PASSIVES.slice(0, 3));
    expect((await hudOf(page)).passiveSlots).toEqual({ used: 3, cap: 4 });
    await setUpgradePool(page, ['pecoPecoRide', 'twoHandQuicken']);
    const cards = await openAndCards(page);
    expect(cards).toContain('pecoPecoRide');
    expect(cards).toContain('twoHandQuicken');
  });

  test('AC-2: the active and passive caps are independent (4 passives do not block skills)', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await takeEach(page, KNIGHT_PASSIVES.slice(0, 4));
    await takeUpgrade(page, 'magnumBreak'); // a new skill is still offered
    await step(page, 100);
    const hud = await hudOf(page);
    expect(hud.activeSlots).toEqual({ used: 1, cap: 4 });
    expect(hud.passiveSlots).toEqual({ used: 4, cap: 4 });
  });
});

test.describe('AC-3: starting skill and evolutions', () => {
  test('AC-3: Sonic Wave (Bash evolved) + 4 actives uses 4 slots and no new skill is offered', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await takeEach(page, KNIGHT_ACTIVES.slice(0, 4));
    await takeUpgradeTimes(page, 'bash', 4);
    await takeUpgradeTimes(page, 'swordMastery', 5);
    await setUpgradePool(page, null);
    await step(page, 100);
    await pickEvolution(page, 'sonicWave');
    const hud = await hudOf(page);
    expect(hud.activeSlots).toEqual({ used: 4, cap: 4 });
    await setUpgradePool(page, ['bowlingBash']);
    expect(await openAndCards(page)).toEqual(['heal', 'heal', 'heal']);
  });

  test('AC-3: Frenzy (Provoke + Endure) replacing two of 4 actives drops used to 3 and a new skill can be offered again', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await takeEach(page, ['magnumBreak', 'pierce']);
    await takeUpgradeTimes(page, 'provoke', 5);
    await takeUpgradeTimes(page, 'endure', 5);
    expect((await hudOf(page)).activeSlots).toEqual({ used: 4, cap: 4 });
    await setUpgradePool(page, null);
    await step(page, 100);
    await pickEvolution(page, 'frenzy');
    expect((await hudOf(page)).activeSlots).toEqual({ used: 3, cap: 4 });
    await takeUpgrade(page, 'bowlingBash'); // offered again
    await step(page, 100);
    expect((await hudOf(page)).activeSlots).toEqual({ used: 4, cap: 4 });
  });

  test('AC-3: with 4 actives at their cap the evolution card still appears for a ready recipe', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await takeEach(page, ['magnumBreak', 'pierce']);
    await takeUpgradeTimes(page, 'provoke', 5);
    await takeUpgradeTimes(page, 'endure', 5);
    expect((await hudOf(page)).activeSlots).toEqual({ used: 4, cap: 4 });
    await setUpgradePool(page, null);
    const open = await (async () => {
      const before = await read(page);
      await grantXp(page, before.xpToNext - before.xp);
      await step(page, 100);
      return read(page);
    })();
    expect(open.levelUp!.evolution).toBe('frenzy');
  });

  test('AC-3: a passive evolution keeps its base slot (Tension Relax: used stays 4 and the 5th passive stays out)', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await takeUpgradeTimes(page, 'swordMastery', 5);
    await takeUpgradeTimes(page, 'hpRecovery', 5);
    await takeEach(page, ['spearMastery', 'pecoPecoRide']);
    expect((await hudOf(page)).passiveSlots).toEqual({ used: 4, cap: 4 });
    await setUpgradePool(page, null);
    await step(page, 100);
    await pickEvolution(page, 'tensionRelax'); // offered although the passive slots are full
    expect((await hudOf(page)).passiveSlots).toEqual({ used: 4, cap: 4 });
    await setUpgradePool(page, ['twoHandQuicken']);
    expect(await openAndCards(page)).toEqual(['heal', 'heal', 'heal']);
  });
});

test.describe('AC-4: everything capped and maxed', () => {
  test('AC-4: Bash + 4 actives and 4 passives at Lv 5: all 3 normal cards are Heal', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await openClass(page, 'knight');
    await takeUpgradeTimes(page, 'bash', 4);
    for (const id of ['magnumBreak', 'pierce', 'bowlingBash', 'brandishSpear']) {
      await takeUpgradeTimes(page, id, 5);
    }
    for (const id of ['swordMastery', 'hpRecovery', 'spearMastery', 'pecoPecoRide']) {
      await takeUpgradeTimes(page, id, 5);
    }
    const hud = await hudOf(page);
    expect(hud.activeSlots).toEqual({ used: 4, cap: 4 });
    expect(hud.passiveSlots).toEqual({ used: 4, cap: 4 });
    await setUpgradePool(page, null);
    const cards = await openAndCards(page);
    expect(cards).toEqual(['heal', 'heal', 'heal']);
  });
});

test.describe('AC-5: HUD list', () => {
  test('AC-5: a fresh Knight shows [Bash 1], no passives', async ({ page }) => {
    await openClass(page, 'knight');
    const hud = await hudOf(page);
    expect(hud.skills).toEqual(['Bash 1']);
    expect(hud.passives).toEqual([]);
  });

  test('AC-5: Bash 3, Pierce 1 and Sword Mastery 2 give the rows and slots used 1/4 and 1/4', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await takeUpgrade(page, 'pierce');
    await takeUpgradeTimes(page, 'bash', 2);
    await takeUpgradeTimes(page, 'swordMastery', 2);
    await step(page, 100);
    const hud = await hudOf(page);
    expect(hud.skills).toEqual(['Bash 3', 'Pierce 1']);
    expect(hud.passives).toEqual(['Sword Mastery 2']);
    expect(hud.activeSlots).toEqual({ used: 1, cap: 4 });
    expect(hud.passiveSlots).toEqual({ used: 1, cap: 4 });
  });

  test('AC-5: a newly picked skill row is last, in the order taken (not catalog order)', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await takeUpgrade(page, 'pierce');
    await takeUpgrade(page, 'magnumBreak');
    await step(page, 100);
    expect((await hudOf(page)).skills).toEqual(['Bash 1', 'Pierce 1', 'Magnum Break 1']);
  });

  test('AC-5: passive rows are in catalog order, not the order taken', async ({ page }) => {
    await openClass(page, 'knight');
    await takeUpgrade(page, 'hpRecovery');
    await takeUpgrade(page, 'swordMastery');
    await step(page, 100);
    expect((await hudOf(page)).passives).toEqual(['Sword Mastery 1', 'Increase HP Recovery 1']);
  });

  test('AC-5: with Sonic Wave owned its row reads "Sonic Wave ★" in the place of Bash', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await takeUpgrade(page, 'pierce');
    await takeUpgradeTimes(page, 'bash', 4);
    await takeUpgradeTimes(page, 'swordMastery', 5);
    await setUpgradePool(page, null);
    await step(page, 100);
    await pickEvolution(page, 'sonicWave');
    const hud = await hudOf(page);
    expect(hud.skills).toEqual(['Sonic Wave ★', 'Pierce 1']);
    expect(hud.passives).toEqual(['Sword Mastery 5']);
  });

  test('AC-5: a passive evolution shows "Name ★" in its base row and no level', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await takeUpgradeTimes(page, 'swordMastery', 5);
    await takeUpgradeTimes(page, 'hpRecovery', 5);
    await setUpgradePool(page, null);
    await step(page, 100);
    await pickEvolution(page, 'tensionRelax');
    expect((await hudOf(page)).passives).toEqual(['Sword Mastery 5', 'Tension Relax ★']);
  });

  test('AC-5: state().hud rows are snapshots (mutating a returned copy does not change the next state)', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    const rows = await page.evaluate(() => {
      const first = window.__test!.state() as unknown as { hud: { skills: string[] } };
      first.hud.skills.push('junk');
      return (window.__test!.state() as unknown as { hud: { skills: string[] } }).hud.skills;
    });
    expect(rows).toEqual(['Bash 1']);
  });
});
