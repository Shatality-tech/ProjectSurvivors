import { describe, expect, it } from 'vitest';
import { createProgression } from '../../../src/progression/rules/progression';
import { totalXpToReach } from '../../../src/progression/rules/xpCurve';

describe('progression', () => {
  it('AC-1: starts at level 1, xp 0, xpToNext 5', () => {
    const progression = createProgression();
    expect(progression.level).toBe(1);
    expect(progression.xp).toBe(0);
    expect(progression.xpToNext).toBe(5);
  });
  it('AC-1: addXp(4) gains no level; then addXp(1) gains one: level 2, xp 0', () => {
    const progression = createProgression();
    expect(progression.addXp(4)).toBe(0);
    expect(progression.level).toBe(1);
    expect(progression.xp).toBe(4);
    expect(progression.addXp(1)).toBe(1);
    expect(progression.level).toBe(2);
    expect(progression.xp).toBe(0);
    expect(progression.xpToNext).toBe(10);
  });
  it('AC-1: from fresh, addXp(15) gains 2 levels: level 3, xp 0', () => {
    const progression = createProgression();
    expect(progression.addXp(15)).toBe(2);
    expect(progression.level).toBe(3);
    expect(progression.xp).toBe(0);
  });
  it('AC-1: from fresh, addXp(16) carries over: level 3, xp 1', () => {
    const progression = createProgression();
    expect(progression.addXp(16)).toBe(2);
    expect(progression.level).toBe(3);
    expect(progression.xp).toBe(1);
  });
  it('AC-1: addXp(0) gains nothing and changes nothing', () => {
    const progression = createProgression();
    expect(progression.addXp(0)).toBe(0);
    expect(progression.level).toBe(1);
    expect(progression.xp).toBe(0);
  });
  it('AC-1: addXp(totalXpToReach(5)) from fresh reaches level 5 with xp 0', () => {
    const progression = createProgression();
    expect(progression.addXp(totalXpToReach(5))).toBe(4);
    expect(progression.level).toBe(5);
    expect(progression.xp).toBe(0);
  });
  it('AC-1: negative, non-finite and non-integer amounts throw RangeError and change nothing', () => {
    const progression = createProgression();
    progression.addXp(3);
    for (const bad of [-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => progression.addXp(bad)).toThrow(RangeError);
    }
    expect(progression.level).toBe(1);
    expect(progression.xp).toBe(3);
  });
  it('AC-1: two instances do not share state', () => {
    const first = createProgression();
    const second = createProgression();
    first.addXp(5);
    expect(second.level).toBe(1);
  });
});
