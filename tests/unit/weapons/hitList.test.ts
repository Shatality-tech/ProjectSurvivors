import { describe, expect, it } from 'vitest';
import { createHitList } from '../../../src/weapons/rules/hitList';

describe('hit list', () => {
  it('AC-2: add(7) then has(7) is true and has(8) is false', () => {
    const hits = createHitList(2);
    hits.add(7);
    expect(hits.has(7)).toBe(true);
    expect(hits.has(8)).toBe(false);
  });
  it('AC-2: clear() forgets every id', () => {
    const hits = createHitList(2);
    hits.add(7);
    hits.clear();
    expect(hits.has(7)).toBe(false);
    expect(hits.isFull()).toBe(false);
  });
  it('AC-2: isFull() is true exactly at capacity', () => {
    const hits = createHitList(2);
    expect(hits.isFull()).toBe(false);
    hits.add(1);
    expect(hits.isFull()).toBe(false);
    hits.add(2);
    expect(hits.isFull()).toBe(true);
  });
  it('AC-2: add over capacity throws RangeError and keeps the stored ids', () => {
    const hits = createHitList(2);
    hits.add(1);
    hits.add(2);
    expect(() => hits.add(3)).toThrow(RangeError);
    expect(hits.has(1)).toBe(true);
    expect(hits.has(2)).toBe(true);
    expect(hits.has(3)).toBe(false);
  });
  it('AC-2: a list can be reused after clear() up to capacity again', () => {
    const hits = createHitList(1);
    hits.add(5);
    hits.clear();
    hits.add(6);
    expect(hits.has(5)).toBe(false);
    expect(hits.has(6)).toBe(true);
  });
  it('AC-2: capacity must be an integer >= 1, else RangeError', () => {
    for (const bad of [0, -1, 1.5, Number.NaN]) {
      expect(() => createHitList(bad)).toThrow(RangeError);
    }
  });
});
