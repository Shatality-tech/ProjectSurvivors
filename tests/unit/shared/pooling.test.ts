import { describe, expect, it } from 'vitest';
import { findOldestActive } from '../../../src/shared/pooling';

const item = (active: boolean, spawnOrder: number) => ({ active, spawnOrder });

describe('findOldestActive', () => {
  it('AC-2: returns the index of the active item with the lowest spawnOrder', () => {
    expect(findOldestActive([item(true, 5), item(true, 2), item(true, 9)])).toBe(1);
  });
  it('AC-2: inactive items are ignored even with a lower spawnOrder', () => {
    expect(findOldestActive([item(false, 0), item(true, 7), item(true, 3)])).toBe(2);
  });
  it('AC-2: none active returns -1', () => {
    expect(findOldestActive([item(false, 1), item(false, 2)])).toBe(-1);
  });
  it('AC-2: empty list returns -1', () => {
    expect(findOldestActive([])).toBe(-1);
  });
  it('AC-2: a single active item at the end is found', () => {
    expect(findOldestActive([item(false, 1), item(false, 2), item(true, 3)])).toBe(2);
  });
});
