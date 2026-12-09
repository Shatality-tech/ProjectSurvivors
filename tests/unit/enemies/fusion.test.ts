import { describe, expect, it } from 'vitest';
import {
  buildFusedTable,
  fusedScale,
  pickFuseTarget,
  type FuseCandidate,
  type FuseQuery,
} from '../../../src/enemies/rules/fusion';

// Slice 15d (docs/slices/15d-fused-spawns-phase-close.md), AC-2 and AC-3: the pure fusion rules.

const TUNING = { maxFuses: 4, scalePerFuse: 0.08, hpPerFuse: 0.5 };
const BASE = { id: 'tarou', hp: 10, xp: 1, radius: 14, speed: 70, contactDamage: 8 };

function candidate(
  x: number,
  y: number,
  options: {
    fuses?: number;
    active?: boolean;
    id?: string;
    crossing?: boolean;
    fromEvent?: boolean;
  } = {},
): FuseCandidate {
  return {
    active: options.active ?? true,
    fuses: options.fuses ?? 0,
    crossing: options.crossing ?? false,
    fromEvent: options.fromEvent ?? false,
    x,
    y,
    def: { id: options.id ?? 'tarou' },
  };
}

const query = (overrides: Partial<FuseQuery> = {}): FuseQuery => ({
  enemyId: 'tarou',
  maxFuses: 4,
  fromX: 0,
  fromY: 0,
  ...overrides,
});

describe('fusedScale', () => {
  it('AC-1: is 1 + scalePerFuse * fuses (1.08 at 1, 1.32 at 4, 1 at 0)', () => {
    expect(fusedScale(0, 0.08)).toBe(1);
    expect(fusedScale(1, 0.08)).toBeCloseTo(1.08, 10);
    expect(fusedScale(4, 0.08)).toBeCloseTo(1.32, 10);
  });
});

describe('buildFusedTable', () => {
  it('AC-2: gives n = 0..maxFuses (5 entries for max 4); index 0 is the base itself', () => {
    const table = buildFusedTable(BASE, TUNING);
    expect(table).toHaveLength(5);
    expect(table[0]).toBe(BASE);
  });

  it('AC-2: hp is x (1 + 0.5 n), xp x (n + 1), radius x (1 + 0.08 n)', () => {
    const table = buildFusedTable(BASE, TUNING);
    for (let n = 1; n <= 4; n++) {
      expect(table[n]!.hp).toBeCloseTo(10 * (1 + 0.5 * n), 10);
      expect(table[n]!.xp).toBe(1 * (n + 1));
      expect(table[n]!.radius).toBeCloseTo(14 * (1 + 0.08 * n), 10);
    }
  });

  it('AC-2: other fields are copied unchanged and the base is not mutated', () => {
    const table = buildFusedTable(BASE, TUNING);
    for (const entry of table) {
      expect(entry.id).toBe('tarou');
      expect(entry.speed).toBe(70);
      expect(entry.contactDamage).toBe(8);
    }
    expect(BASE).toMatchObject({ hp: 10, xp: 1, radius: 14 });
  });

  it('AC-2: maxFuses 0 gives just the base; other limits give maxFuses + 1 entries', () => {
    expect(buildFusedTable(BASE, { ...TUNING, maxFuses: 0 })).toEqual([BASE]);
    expect(buildFusedTable(BASE, { maxFuses: 2, scalePerFuse: 0.5, hpPerFuse: 1 })).toHaveLength(3);
    expect(
      buildFusedTable(BASE, { maxFuses: 2, scalePerFuse: 0.5, hpPerFuse: 1 })[2]!.radius,
    ).toBeCloseTo(28, 10);
    expect(buildFusedTable(BASE, { maxFuses: 2, scalePerFuse: 0.5, hpPerFuse: 1 })[2]!.hp).toBe(30);
  });
});

describe('pickFuseTarget', () => {
  it('AC-3: picks the candidate farthest from the query point', () => {
    const list = [candidate(10, 0), candidate(300, 0), candidate(-200, 50), candidate(0, 100)];
    expect(pickFuseTarget(list, list.length, query())).toBe(1);
  });

  it('AC-3: measures distance from fromX/fromY, not from the origin', () => {
    const list = [candidate(500, 0), candidate(-100, 0)];
    expect(pickFuseTarget(list, 2, query({ fromX: 600, fromY: 0 }))).toBe(1);
  });

  it('AC-3: ties go to the lowest index', () => {
    const list = [candidate(10, 0), candidate(0, 200), candidate(-200, 0), candidate(200, 0)];
    expect(pickFuseTarget(list, list.length, query())).toBe(1);
  });

  it('AC-3: skips inactive candidates', () => {
    const list = [candidate(100, 0), candidate(900, 0, { active: false })];
    expect(pickFuseTarget(list, 2, query())).toBe(0);
  });

  it('AC-3: skips other enemy ids', () => {
    const list = [candidate(100, 0), candidate(900, 0, { id: 'thiefBug' })];
    expect(pickFuseTarget(list, 2, query())).toBe(0);
  });

  it('AC-2: skips candidates at the fuse limit and takes the farthest below it', () => {
    const list = [candidate(100, 0, { fuses: 3 }), candidate(900, 0, { fuses: 4 })];
    expect(pickFuseTarget(list, 2, query())).toBe(0);
  });

  it('AC-2: returns -1 when every same-kind candidate is at the limit (spawn dropped)', () => {
    const list = [candidate(100, 0, { fuses: 4 }), candidate(900, 0, { fuses: 4 })];
    expect(pickFuseTarget(list, 2, query())).toBe(-1);
  });

  it('AC-2: a lower maxFuses in the query lowers the limit', () => {
    const list = [candidate(100, 0, { fuses: 2 })];
    expect(pickFuseTarget(list, 1, query({ maxFuses: 2 }))).toBe(-1);
    expect(pickFuseTarget(list, 1, query({ maxFuses: 3 }))).toBe(0);
  });

  it('AC-3: returns -1 for an empty list, a zero count, or no candidate of that id', () => {
    expect(pickFuseTarget([], 0, query())).toBe(-1);
    expect(pickFuseTarget([candidate(5, 5)], 0, query())).toBe(-1);
    expect(pickFuseTarget([candidate(5, 5, { id: 'thiefBug' })], 1, query())).toBe(-1);
  });

  it('AC-5: a candidate at or past `count` is never picked (boss and elite slots)', () => {
    const list = [candidate(10, 0), candidate(20, 0), candidate(9000, 0), candidate(8000, 0)];
    expect(pickFuseTarget(list, 2, query())).toBe(1);
    expect(pickFuseTarget(list, 0, query())).toBe(-1);
  });

  it('Slice 44b AC-3: skips crossing candidates (swarm members are never fusion targets)', () => {
    const list = [candidate(100, 0), candidate(900, 0, { crossing: true })];
    expect(pickFuseTarget(list, 2, query())).toBe(0);
    expect(pickFuseTarget([candidate(900, 0, { crossing: true })], 1, query())).toBe(-1);
  });

  it('Slice 44b review: skips fromEvent candidates (ring and swarm members are never fusion targets)', () => {
    const list = [candidate(100, 0), candidate(900, 0, { fromEvent: true })];
    expect(pickFuseTarget(list, 2, query())).toBe(0);
    expect(pickFuseTarget([candidate(900, 0, { fromEvent: true })], 1, query())).toBe(-1);
  });

  it('AC-3: is pure: the same input gives the same output and nothing is mutated', () => {
    const list = [candidate(10, 0), candidate(300, 0, { fuses: 1 })];
    const q = query();
    const first = pickFuseTarget(list, 2, q);
    expect(pickFuseTarget(list, 2, q)).toBe(first);
    expect(list[1]!.fuses).toBe(1);
    expect(q).toEqual(query());
  });
});
