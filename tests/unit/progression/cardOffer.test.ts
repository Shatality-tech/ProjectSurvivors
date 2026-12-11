import { describe, expect, it } from 'vitest';
import { offerCards } from '../../../src/progression/rules/cardOffer';
import { createRng, type Rng } from '../../../src/shared/rng';

// Slice 16d (docs/slices/16d-mvp-reward.md) AC-3: the MVP chest's card offer. Ids are made up so
// the rule is tested without the data file.

const ALL = ['boss', 'a', 'b', 'c'] as const;
type Id = (typeof ALL)[number];

/** An Rng that returns the scripted values (cycling), with int/float derived from next. */
function scripted(...values: number[]): Rng & { calls: number } {
  let index = 0;
  const rng = {
    seed: 0,
    calls: 0,
    next(): number {
      rng.calls++;
      const value = values[index % values.length]!;
      index++;
      return value;
    },
    int(min: number, max: number): number {
      return min + Math.floor(rng.next() * (max - min + 1));
    },
    float(min: number, max: number): number {
      return min + rng.next() * (max - min);
    },
  };
  return rng;
}

const offer = (owned: Id[], bossCard: Id | null, count: number, rng: Rng): Id[] =>
  offerCards<Id>(ALL, new Set(owned), bossCard, count, rng);

describe('AC-3: offerCards', () => {
  it('AC-3: the boss card is first, then 2 different cards from the rest', () => {
    const result = offer([], 'boss', 3, createRng(1));
    expect(result).toHaveLength(3);
    expect(result[0]).toBe('boss');
    expect(new Set(result).size).toBe(3);
    for (const id of result.slice(1)) expect(['a', 'b', 'c']).toContain(id);
  });

  it('AC-3: draws are uniform over the remaining unowned cards in catalog order (low roll first, high roll last)', () => {
    expect(offer([], 'boss', 3, scripted(0))).toEqual(['boss', 'a', 'b']);
    expect(offer([], 'boss', 3, scripted(0.999))).toEqual(['boss', 'c', 'b']);
  });

  it('AC-3: a drawn card leaves the pool: a repeated roll never gives a duplicate', () => {
    for (const value of [0, 0.3, 0.5, 0.999]) {
      const result = offer([], 'boss', 3, scripted(value));
      expect(new Set(result).size, `roll ${value}`).toBe(result.length);
    }
  });

  it('AC-3: an owned card is never offered', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const result = offer(['a'], 'boss', 3, createRng(seed));
      expect(result, `seed ${seed}`).not.toContain('a');
      expect(result[0]).toBe('boss');
      expect(result).toHaveLength(3);
    }
  });

  it('AC-3: an owned boss card is just excluded: 3 cards from the others', () => {
    const result = offer(['boss'], 'boss', 3, createRng(3));
    expect(result).not.toContain('boss');
    expect(result).toHaveLength(3);
    expect(new Set(result).size).toBe(3);
  });

  it('AC-3: with fewer than 2 others left, fewer cards show and none repeats', () => {
    expect(offer(['a', 'b'], 'boss', 3, createRng(1))).toEqual(['boss', 'c']);
    expect(offer(['a', 'b', 'c'], 'boss', 3, createRng(1))).toEqual(['boss']);
  });

  it('AC-3: everything owned gives an empty offer', () => {
    expect(offer(['boss', 'a', 'b', 'c'], 'boss', 3, createRng(1))).toEqual([]);
  });

  it('AC-3: no boss card (null) gives `count` different cards from all the unowned', () => {
    const result = offer(['a'], null, 3, createRng(2));
    expect(result).toHaveLength(3);
    expect(new Set(result).size).toBe(3);
    expect(result).not.toContain('a');
  });

  it('AC-3: count caps the offer (count 1 is the boss card alone, 0 is empty)', () => {
    expect(offer([], 'boss', 1, createRng(1))).toEqual(['boss']);
    expect(offer([], 'boss', 0, createRng(1))).toEqual([]);
  });

  it('AC-3: one rng call per drawn card, none for the boss card', () => {
    const rng = scripted(0.2);
    offer([], 'boss', 3, rng);
    expect(rng.calls).toBe(2);
  });

  it('AC-3: the same seed gives the same offer; seeds can differ', () => {
    for (const seed of [1, 2, 3]) {
      expect(offer([], 'boss', 3, createRng(seed))).toEqual(offer([], 'boss', 3, createRng(seed)));
    }
    const seen = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) seen.add(offer([], 'boss', 3, createRng(seed)).join());
    expect(seen.size).toBeGreaterThan(1);
  });

  it('AC-3: the inputs are not modified', () => {
    const owned = new Set<Id>(['a']);
    const all = [...ALL];
    offerCards<Id>(all, owned, 'boss', 3, createRng(1));
    expect([...owned]).toEqual(['a']);
    expect(all).toEqual([...ALL]);
  });
});
