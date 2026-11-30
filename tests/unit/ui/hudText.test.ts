import { describe, expect, it } from 'vitest';
import { formatHp, formatKills, formatLoadout, hpFraction } from '../../../src/ui/rules/hudText';
import { formatRunTime } from '../../../src/run/rules/runSummary';

describe('AC-1: formatHp', () => {
  it('AC-1: full health reads HP 100/100', () => {
    expect(formatHp(100, 100)).toBe('HP 100/100');
  });

  it('AC-1: fractional HP is rounded up (72.4 -> HP 73/100)', () => {
    expect(formatHp(72.4, 100)).toBe('HP 73/100');
  });

  it('AC-1: a tiny positive HP still shows 1, never 0', () => {
    expect(formatHp(0.01, 100)).toBe('HP 1/100');
  });

  it('AC-1: zero HP reads HP 0/100', () => {
    expect(formatHp(0, 100)).toBe('HP 0/100');
  });

  it('AC-1: negative HP is clamped to HP 0/100', () => {
    expect(formatHp(-5, 100)).toBe('HP 0/100');
    expect(formatHp(-0.2, 100)).toBe('HP 0/100');
  });

  it('AC-1: maxHp is shown as is', () => {
    expect(formatHp(50, 120)).toBe('HP 50/120');
  });
});

describe('AC-1: formatKills', () => {
  it('AC-1: Kills 0 and Kills 1234', () => {
    expect(formatKills(0)).toBe('Kills 0');
    expect(formatKills(1)).toBe('Kills 1');
    expect(formatKills(1234)).toBe('Kills 1234');
  });
});

describe('AC-1: timer via formatRunTime', () => {
  it('AC-1: 0 -> 0:00, 61000 -> 1:01, 300000 -> 5:00', () => {
    expect(formatRunTime(0)).toBe('0:00');
    expect(formatRunTime(61000)).toBe('1:01');
    expect(formatRunTime(300000)).toBe('5:00');
  });
});

describe('AC-1: formatLoadout', () => {
  it('AC-1: owned entries in the given order joined by two spaces', () => {
    expect(
      formatLoadout([
        { name: 'Bolt', level: 3 },
        { name: 'Orbit', level: 1 },
      ]),
    ).toBe('Bolt 3  Orbit 1');
  });

  it('AC-1: level-0 entries are omitted', () => {
    expect(
      formatLoadout([
        { name: 'Bolt', level: 1 },
        { name: 'Orbit', level: 0 },
        { name: 'Pulse', level: 2 },
      ]),
    ).toBe('Bolt 1  Pulse 2');
  });

  it('AC-1: no entries, or only level-0 entries, give the empty string', () => {
    expect(formatLoadout([])).toBe('');
    expect(formatLoadout([{ name: 'Might', level: 0 }])).toBe('');
  });

  it('AC-1: a single entry has no separator', () => {
    expect(formatLoadout([{ name: 'Might', level: 2 }])).toBe('Might 2');
  });
});

describe('AC-1: hpFraction', () => {
  it('AC-1: hp / maxHp inside the range', () => {
    expect(hpFraction(100, 100)).toBe(1);
    expect(hpFraction(50, 100)).toBeCloseTo(0.5, 10);
    expect(hpFraction(0, 100)).toBe(0);
  });

  it('AC-1: clamped to [0, 1]', () => {
    expect(hpFraction(-10, 100)).toBe(0);
    expect(hpFraction(150, 100)).toBe(1);
  });

  it('AC-1: RangeError unless maxHp > 0', () => {
    expect(() => hpFraction(10, 0)).toThrow(RangeError);
    expect(() => hpFraction(10, -1)).toThrow(RangeError);
  });
});
