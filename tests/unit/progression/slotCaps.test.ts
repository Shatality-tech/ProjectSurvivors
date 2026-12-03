import { describe, expect, it } from 'vitest';
import {
  activeSlotsUsed,
  passiveSlotsUsed,
  withinSlotCaps,
} from '../../../src/progression/rules/slotCaps';
import { SLOT_CAPS } from '../../../src/data/upgrades';

// Slice 42c (docs/slices/42c-slot-caps-hud-skill-list.md): slot counting and the offer filter.

type Entry = { id: string; kind: 'skill' | 'passive' };
const CAPS = { active: 4, passive: 4 };
const ids = (entries: readonly Entry[]): string[] => entries.map((entry) => entry.id);

const CATALOG: Entry[] = [
  { id: 'bash', kind: 'skill' },
  { id: 'a1', kind: 'skill' },
  { id: 'a2', kind: 'skill' },
  { id: 'a3', kind: 'skill' },
  { id: 'a4', kind: 'skill' },
  { id: 'a5', kind: 'skill' },
  { id: 'p1', kind: 'passive' },
  { id: 'p2', kind: 'passive' },
  { id: 'p3', kind: 'passive' },
  { id: 'p4', kind: 'passive' },
  { id: 'p5', kind: 'passive' },
];

describe('AC-1: SLOT_CAPS and activeSlotsUsed', () => {
  it('AC-1: SLOT_CAPS is 4 active + 4 passive', () => {
    expect(SLOT_CAPS).toEqual({ active: 4, passive: 4 });
  });

  it('AC-3: activeSlotsUsed = owned skills - 1 (the starting skill is free)', () => {
    expect(activeSlotsUsed(1)).toBe(0);
    expect(activeSlotsUsed(2)).toBe(1);
    expect(activeSlotsUsed(5)).toBe(4);
  });

  it('AC-3: activeSlotsUsed never goes below 0 (no skills owned)', () => {
    expect(activeSlotsUsed(0)).toBe(0);
  });
});

describe('AC-2: passiveSlotsUsed', () => {
  it('AC-2: counts passives with level >= 1', () => {
    expect(passiveSlotsUsed({ a: 3, b: 1, c: 0, d: 0 }, 0)).toBe(2);
  });

  it('AC-2: no passives owned is 0', () => {
    expect(passiveSlotsUsed({}, 0)).toBe(0);
    expect(passiveSlotsUsed({ a: 0 }, 0)).toBe(0);
  });

  it('AC-2: an owned passive evolution holds the slot of its base (base reads level 0)', () => {
    expect(passiveSlotsUsed({ a: 0, b: 2 }, 1)).toBe(2);
    expect(passiveSlotsUsed({ a: 0, b: 0 }, 2)).toBe(2);
  });
});

describe('AC-1: withinSlotCaps, active', () => {
  it('AC-1: at 4 used, unowned skills are dropped; owned skills and all passives stay, order kept', () => {
    const levels = { bash: 2, a1: 1, a2: 1, a3: 1, a4: 1 };
    const result = withinSlotCaps(CATALOG, levels, { active: 4, passive: 0 }, CAPS);
    expect(ids(result)).toEqual(['bash', 'a1', 'a2', 'a3', 'a4', 'p1', 'p2', 'p3', 'p4', 'p5']);
  });

  it('AC-1: at 3 used, an unowned skill is still offered', () => {
    const levels = { bash: 2, a1: 1, a2: 1, a3: 1 };
    const result = withinSlotCaps(CATALOG, levels, { active: 3, passive: 0 }, CAPS);
    expect(ids(result)).toContain('a4');
    expect(ids(result)).toContain('a5');
  });

  it('AC-1: above the cap (bench builds own 6) unowned skills are dropped too', () => {
    const result = withinSlotCaps(CATALOG, { a1: 1 }, { active: 6, passive: 0 }, CAPS);
    expect(ids(result)).toContain('a1');
    expect(ids(result)).not.toContain('a2');
  });

  it('AC-1: an owned skill at max level stays in the filter output (the offer rules drop it elsewhere)', () => {
    const result = withinSlotCaps(CATALOG, { a1: 5 }, { active: 4, passive: 0 }, CAPS);
    expect(ids(result)).toContain('a1');
  });
});

describe('AC-2: withinSlotCaps, passive', () => {
  it('AC-2: at 4 used, unowned passives are dropped, owned passives and all skills stay', () => {
    const levels = { p1: 1, p2: 2, p3: 1, p4: 4 };
    const result = withinSlotCaps(CATALOG, levels, { active: 0, passive: 4 }, CAPS);
    expect(ids(result)).toEqual(['bash', 'a1', 'a2', 'a3', 'a4', 'a5', 'p1', 'p2', 'p3', 'p4']);
  });

  it('AC-2: at 3 used, the 4th and 5th passive can be offered', () => {
    const levels = { p1: 1, p2: 1, p3: 1 };
    const result = withinSlotCaps(CATALOG, levels, { active: 0, passive: 3 }, CAPS);
    expect(ids(result)).toContain('p4');
    expect(ids(result)).toContain('p5');
  });

  it('AC-2: the two kinds are independent (passives full, skills not)', () => {
    const levels = { p1: 1, p2: 1, p3: 1, p4: 1 };
    const result = withinSlotCaps(CATALOG, levels, { active: 1, passive: 4 }, CAPS);
    expect(ids(result)).toContain('a5');
    expect(ids(result)).not.toContain('p5');
  });
});

describe('AC-4: withinSlotCaps, both full', () => {
  it('AC-4: only owned entries remain; an empty catalog gives an empty list', () => {
    const levels = { bash: 5, a1: 5, p1: 5 };
    const result = withinSlotCaps(CATALOG, levels, { active: 4, passive: 4 }, CAPS);
    expect(ids(result)).toEqual(['bash', 'a1', 'p1']);
    expect(withinSlotCaps([], {}, { active: 4, passive: 4 }, CAPS)).toEqual([]);
  });

  it('AC-1: does not mutate the catalog and returns a new array', () => {
    const before = ids(CATALOG);
    const result = withinSlotCaps(CATALOG, {}, { active: 0, passive: 0 }, CAPS);
    expect(result).not.toBe(CATALOG);
    expect(ids(CATALOG)).toEqual(before);
    expect(ids(result)).toEqual(before);
  });
});
