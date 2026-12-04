import { describe, expect, it } from 'vitest';
import { nextUnlockedIndex } from '../../../src/ui/rules/characterPick';
import { CHARACTER_PICKS } from '../../../src/data/characters';

// Slice 16 AC-2: Left/Right on the menu skip locked cards and stop at the ends.
// Direction: -1 = Left / A, +1 = Right / D.

const LEFT = -1;
const RIGHT = 1;

const pick = (character: string | null) => ({ character });

describe('AC-2: nextUnlockedIndex', () => {
  const picks = [pick('knight'), pick('wizard'), pick(null), pick(null)];

  it('AC-2: Right moves to the next unlocked card, Left back', () => {
    expect(nextUnlockedIndex(picks, 0, RIGHT)).toBe(1);
    expect(nextUnlockedIndex(picks, 1, LEFT)).toBe(0);
  });

  it('AC-2: stops at the first card going Left', () => {
    expect(nextUnlockedIndex(picks, 0, LEFT)).toBe(0);
  });

  it('AC-2: stops at the last unlocked card going Right when only locked cards follow', () => {
    expect(nextUnlockedIndex(picks, 1, RIGHT)).toBe(1);
  });

  it('AC-2: skips a locked card between two unlocked ones, both ways', () => {
    const gap = [pick('a'), pick(null), pick('b')];
    expect(nextUnlockedIndex(gap, 0, RIGHT)).toBe(2);
    expect(nextUnlockedIndex(gap, 2, LEFT)).toBe(0);
  });

  it('AC-2: skips several locked cards in a row', () => {
    const gap = [pick('a'), pick(null), pick(null), pick(null), pick('b')];
    expect(nextUnlockedIndex(gap, 0, RIGHT)).toBe(4);
    expect(nextUnlockedIndex(gap, 4, LEFT)).toBe(0);
  });

  it('AC-2: stops at the last card going Right when it is unlocked', () => {
    const open = [pick('a'), pick('b')];
    expect(nextUnlockedIndex(open, 1, RIGHT)).toBe(1);
  });

  it('AC-2: locked cards at the start are skipped going Left (stays put)', () => {
    const lockedFirst = [pick(null), pick('a')];
    expect(nextUnlockedIndex(lockedFirst, 1, LEFT)).toBe(1);
  });

  it('AC-2: with every card locked the index stays', () => {
    const none = [pick(null), pick(null)];
    expect(nextUnlockedIndex(none, 0, RIGHT)).toBe(0);
    expect(nextUnlockedIndex(none, 1, LEFT)).toBe(1);
  });

  it('AC-2: a single card stays', () => {
    expect(nextUnlockedIndex([pick('a')], 0, RIGHT)).toBe(0);
    expect(nextUnlockedIndex([pick('a')], 0, LEFT)).toBe(0);
  });

  it('AC-2: does not mutate the picks', () => {
    const copy = JSON.stringify(picks);
    nextUnlockedIndex(picks, 0, RIGHT);
    expect(JSON.stringify(picks)).toBe(copy);
  });

  // Owner 2026-12-04: only the Knight card is unlocked while the work is Knight-only.
  it('AC-2: the real menu list: Right, Right, Left from Knight ends on Knight', () => {
    let index = 0;
    index = nextUnlockedIndex(CHARACTER_PICKS, index, RIGHT);
    expect(index).toBe(0);
    index = nextUnlockedIndex(CHARACTER_PICKS, index, RIGHT);
    expect(index).toBe(0);
    index = nextUnlockedIndex(CHARACTER_PICKS, index, LEFT);
    expect(index).toBe(0);
  });
});
