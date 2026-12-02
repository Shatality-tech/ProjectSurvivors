import { describe, expect, it } from 'vitest';
import {
  HEAL_ID,
  pickReplacement,
  pickUpgrades,
  rerollChoices,
  type IntSource,
  type UpgradeChoice,
  type UpgradeOption,
} from '../../../src/progression/rules/upgradePicks';
import { UPGRADES, HEAL, OFFER_WEIGHTS } from '../../../src/data/upgrades';
import { SKILLS } from '../../../src/data/skills';
import { PASSIVES } from '../../../src/data/passives';
import { createRng } from '../../../src/shared/rng';

const OPTIONS: readonly UpgradeOption[] = ['a', 'b', 'c', 'd', 'e'].map((id) => ({
  id,
  maxLevel: 5,
}));

const idsOf = (choices: readonly UpgradeChoice[]): string[] => choices.map((c) => c.id);

describe('pickUpgrades (synthetic 5-option catalog)', () => {
  it('AC-2: returns 3 choices with distinct ids, each at current level + 1', () => {
    const levels: Record<string, number> = { a: 0, b: 1, c: 2, d: 3, e: 4 };
    for (let seed = 1; seed <= 50; seed++) {
      const choices = pickUpgrades(OPTIONS, levels, createRng(seed), 3);
      expect(choices).toHaveLength(3);
      expect(new Set(idsOf(choices)).size).toBe(3);
      for (const choice of choices) {
        expect(choice.id).not.toBe(HEAL_ID);
        expect(choice.level).toBe(levels[choice.id]! + 1);
      }
    }
  });
  it('AC-2: a missing level entry counts as level 0, so the offered level is 1', () => {
    const choices = pickUpgrades(OPTIONS, {}, createRng(1), 3);
    for (const choice of choices) expect(choice.level).toBe(1);
  });
  it('AC-2: an option at its max level is never offered', () => {
    const levels = { a: 5, b: 5, c: 0, d: 0, e: 0 };
    for (let seed = 1; seed <= 100; seed++) {
      const ids = idsOf(pickUpgrades(OPTIONS, levels, createRng(seed), 3));
      expect(ids).not.toContain('a');
      expect(ids).not.toContain('b');
      expect(ids).not.toContain(HEAL_ID);
    }
  });
  it('AC-2: with 2 available options, both are offered plus 1 Heal at level 0', () => {
    const levels = { a: 5, b: 5, c: 5, d: 1, e: 2 };
    for (let seed = 1; seed <= 30; seed++) {
      const choices = pickUpgrades(OPTIONS, levels, createRng(seed), 3);
      expect(choices).toHaveLength(3);
      const sorted = [...choices].sort((x, y) => x.id.localeCompare(y.id));
      expect(sorted).toEqual([
        { id: 'd', level: 2 },
        { id: 'e', level: 3 },
        { id: HEAL_ID, level: 0 },
      ]);
    }
  });
  it('AC-2: with 0 available options the choices are 3 Heals', () => {
    const levels = { a: 5, b: 5, c: 5, d: 5, e: 5 };
    expect(pickUpgrades(OPTIONS, levels, createRng(1), 3)).toEqual([
      { id: HEAL_ID, level: 0 },
      { id: HEAL_ID, level: 0 },
      { id: HEAL_ID, level: 0 },
    ]);
  });
  it('AC-2: an empty catalog gives 3 Heals', () => {
    expect(pickUpgrades([], {}, createRng(1), 3)).toEqual([
      { id: HEAL_ID, level: 0 },
      { id: HEAL_ID, level: 0 },
      { id: HEAL_ID, level: 0 },
    ]);
  });
  it('AC-2: exactly 3 available options are all offered (no Heal)', () => {
    const levels = { a: 5, b: 5, c: 0, d: 0, e: 0 };
    const ids = idsOf(pickUpgrades(OPTIONS, levels, createRng(3), 3)).sort();
    expect(ids).toEqual(['c', 'd', 'e']);
  });
  it('AC-2: same seed and inputs give an identical result', () => {
    const levels = { a: 1, b: 0, c: 2, d: 0, e: 4 };
    for (let seed = 1; seed <= 20; seed++) {
      expect(pickUpgrades(OPTIONS, levels, createRng(seed), 3)).toEqual(
        pickUpgrades(OPTIONS, levels, createRng(seed), 3),
      );
    }
  });
  it('AC-2: over seeds 1..200 every available option appears at least once in slot 0', () => {
    const seenInSlotZero = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      seenInSlotZero.add(pickUpgrades(OPTIONS, {}, createRng(seed), 3)[0]!.id);
    }
    expect([...seenInSlotZero].sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
  it('AC-2: does not mutate the options or levels it is given', () => {
    const levels = { a: 1 };
    const snapshotOptions = JSON.stringify(OPTIONS);
    pickUpgrades(OPTIONS, levels, createRng(1), 3);
    expect(JSON.stringify(OPTIONS)).toBe(snapshotOptions);
    expect(levels).toEqual({ a: 1 });
  });
  it('AC-2: count must be a positive integer, else RangeError', () => {
    for (const bad of [0, -1, 1.5, Number.NaN]) {
      expect(() => pickUpgrades(OPTIONS, {}, createRng(1), bad)).toThrow(RangeError);
    }
  });
  it('AC-2: HEAL_ID is "heal"', () => {
    expect(HEAL_ID).toBe('heal');
  });
});

/** Slice 07 decision 1: the Bolt entry of the real catalog (the other entries join the pool in slice 07). */
const BOLT_ONLY = UPGRADES.filter((u) => u.id === 'fireBolt');

describe('pickUpgrades (real catalog)', () => {
  it('AC-2: Bolt at L1 offers exactly one bolt level 2 and two Heals', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const choices = pickUpgrades(BOLT_ONLY, { fireBolt: 1 }, createRng(seed), 3);
      expect(choices).toHaveLength(3);
      expect(choices.filter((c) => c.id === 'fireBolt')).toEqual([{ id: 'fireBolt', level: 2 }]);
      expect(choices.filter((c) => c.id === HEAL_ID)).toEqual([
        { id: HEAL_ID, level: 0 },
        { id: HEAL_ID, level: 0 },
      ]);
    }
  });
  it('AC-2: Bolt at L5 offers 3 Heals', () => {
    const choices = pickUpgrades(BOLT_ONLY, { fireBolt: 5 }, createRng(1), 3);
    expect(choices).toEqual([
      { id: HEAL_ID, level: 0 },
      { id: HEAL_ID, level: 0 },
      { id: HEAL_ID, level: 0 },
    ]);
  });
});

describe('upgrades data', () => {
  it('AC-2: every upgrade id refers to an existing skill and maxLevel = upgrades.length + 1', () => {
    expect(UPGRADES.length).toBeGreaterThan(0);
    for (const upgrade of UPGRADES) {
      if (upgrade.kind === 'skill') {
        expect(Object.keys(SKILLS)).toContain(upgrade.id);
        expect(upgrade.maxLevel).toBe(SKILLS[upgrade.id].upgrades.length + 1);
      } else {
        expect(Object.keys(PASSIVES)).toContain(upgrade.id);
      }
    }
  });
  it('AC-2: upgrade ids are unique and never equal the Heal id', () => {
    const ids = UPGRADES.map((u) => u.id as string);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain(HEAL_ID);
  });
  it('AC-2: Phase 4 catalog holds Bolt with max level 5', () => {
    expect(UPGRADES.find((u) => u.id === 'fireBolt')?.maxLevel).toBe(5);
  });
  it('AC-2: Heal heals 30 HP', () => {
    expect(HEAL.amount).toBe(30);
  });
});

// Owner request 2026-12-01: an entry the player already owns (level >= 1, not maxed) is offered
// 30% more often than one they don't own, so skills reach max level (and evolve) sooner.
describe('AC-2: owned entries are offered more often (offer weights)', () => {
  const WEIGHTS = { owned: 130, fresh: 100 };
  const SEEDS = 6000;

  /** How often each id lands on the single card over `SEEDS` seeds. */
  function singleCardCounts(
    levels: Readonly<Record<string, number>>,
    weights?: { owned: number; fresh: number },
  ): Record<string, number> {
    const counts: Record<string, number> = { a: 0, b: 0, c: 0, d: 0, e: 0 };
    for (let seed = 1; seed <= SEEDS; seed++) {
      const id = pickUpgrades(OPTIONS, levels, createRng(seed), 1, weights)[0]!.id;
      counts[id] = (counts[id] ?? 0) + 1;
    }
    return counts;
  }

  it('AC-2: data: an owned entry weighs 130, a new one 100 (30% more often)', () => {
    expect(OFFER_WEIGHTS).toEqual(WEIGHTS);
  });

  it('AC-2: with one owned entry among 5, it is offered about 1.3x as often as each new one', () => {
    const counts = singleCardCounts({ a: 1 }, WEIGHTS);
    const freshAverage = (counts.b! + counts.c! + counts.d! + counts.e!) / 4;
    const ratio = counts.a! / freshAverage;
    expect(ratio).toBeGreaterThan(1.18);
    expect(ratio).toBeLessThan(1.42);
  });

  it('AC-2: without weights (default) every entry is equally likely', () => {
    const counts = singleCardCounts({ a: 1 });
    for (const id of ['a', 'b', 'c', 'd', 'e']) {
      expect(counts[id]! / SEEDS).toBeGreaterThan(0.17);
      expect(counts[id]! / SEEDS).toBeLessThan(0.23);
    }
  });

  it('AC-2: a maxed entry gets no weight: it is never offered even if owned', () => {
    const levels = { a: 5, b: 1, c: 0, d: 0, e: 0 };
    for (let seed = 1; seed <= 100; seed++) {
      expect(idsOf(pickUpgrades(OPTIONS, levels, createRng(seed), 3, WEIGHTS))).not.toContain('a');
    }
  });

  it('AC-2: weighted picks stay distinct, at current level + 1, and deterministic per seed', () => {
    const levels: Record<string, number> = { a: 1, b: 0, c: 2, d: 0, e: 4 };
    for (let seed = 1; seed <= 50; seed++) {
      const choices = pickUpgrades(OPTIONS, levels, createRng(seed), 3, WEIGHTS);
      expect(new Set(idsOf(choices)).size).toBe(3);
      for (const choice of choices) expect(choice.level).toBe(levels[choice.id]! + 1);
      expect(choices).toEqual(pickUpgrades(OPTIONS, levels, createRng(seed), 3, WEIGHTS));
    }
  });

  it('AC-2: weights must be positive integers, else RangeError', () => {
    for (const bad of [
      { owned: 0, fresh: 100 },
      { owned: 130, fresh: -1 },
      { owned: 1.5, fresh: 100 },
    ]) {
      expect(() => pickUpgrades(OPTIONS, {}, createRng(1), 3, bad)).toThrow(RangeError);
    }
  });
});

/** Wraps a seeded rng and counts the draws, so a test can pin how many `int` calls a function makes. */
function countingRng(seed: number): IntSource & { calls: number } {
  const inner = createRng(seed);
  const counted = {
    calls: 0,
    int(min: number, max: number): number {
      counted.calls++;
      return inner.int(min, max);
    },
  };
  return counted;
}

describe('rerollChoices', () => {
  it('AC-1: is exactly one pickUpgrades(..., 3, ...) call: same cards, same number of draws', () => {
    const levels = { a: 1, b: 0, c: 2, d: 0, e: 4 };
    const weights = { owned: 130, fresh: 100 };
    for (let seed = 1; seed <= 30; seed++) {
      const viaReroll = countingRng(seed);
      const viaPick = countingRng(seed);
      expect(rerollChoices(OPTIONS, levels, viaReroll, weights)).toEqual(
        pickUpgrades(OPTIONS, levels, viaPick, 3, weights),
      );
      expect(viaReroll.calls).toBe(viaPick.calls);
    }
  });
  it('AC-1: leaves the rng in the same state as a normal draw (next value equal)', () => {
    const a = createRng(7);
    const b = createRng(7);
    rerollChoices(OPTIONS, {}, a, { owned: 130, fresh: 100 });
    pickUpgrades(OPTIONS, {}, b, 3, { owned: 130, fresh: 100 });
    expect(a.int(0, 1_000_000)).toBe(b.int(0, 1_000_000));
  });
});

describe('pickReplacement', () => {
  const weights = { owned: 130, fresh: 100 };
  it('AC-2: never returns an id in `shown`', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const choice = pickReplacement(OPTIONS, { a: 1 }, ['a', 'b'], createRng(seed), weights);
      expect(['c', 'd', 'e']).toContain(choice.id);
      expect(choice.level).toBe(1);
    }
  });
  it('AC-2: offers the next level of an owned entry', () => {
    const choice = pickReplacement([{ id: 'x', maxLevel: 5 }], { x: 2 }, [], createRng(1), weights);
    expect(choice).toEqual({ id: 'x', level: 3 });
  });
  it('AC-2: makes exactly one rng.int draw', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rng = countingRng(seed);
      pickReplacement(OPTIONS, {}, ['a', 'b'], rng, weights);
      expect(rng.calls).toBe(1);
    }
  });
  it('AC-2: makes no draw and returns Heal when nothing is left (3-entry catalog, all shown)', () => {
    const rng = countingRng(1);
    expect(pickReplacement(OPTIONS.slice(0, 3), {}, ['a', 'b', 'c'], rng, weights)).toEqual({
      id: HEAL_ID,
      level: 0,
    });
    expect(rng.calls).toBe(0);
  });
  it('AC-2: returns Heal when the rest of the catalog is maxed', () => {
    const levels = { a: 5, b: 5, c: 5, d: 5, e: 5 };
    expect(pickReplacement(OPTIONS, levels, [], createRng(1), weights)).toEqual({
      id: HEAL_ID,
      level: 0,
    });
  });
  it('AC-2: does not mutate options, levels or shown', () => {
    const levels = { a: 1 };
    const shown = ['a', 'b'];
    const before = JSON.stringify([OPTIONS, levels, shown]);
    pickReplacement(OPTIONS, levels, shown, createRng(1), weights);
    expect(JSON.stringify([OPTIONS, levels, shown])).toBe(before);
  });
  it('AC-2: deterministic per seed', () => {
    for (let seed = 1; seed <= 20; seed++) {
      expect(pickReplacement(OPTIONS, {}, ['a'], createRng(seed), weights)).toEqual(
        pickReplacement(OPTIONS, {}, ['a'], createRng(seed), weights),
      );
    }
  });
});
