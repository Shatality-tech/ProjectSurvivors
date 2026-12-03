import { describe, expect, it } from 'vitest';
import {
  formatHp,
  formatKills,
  formatLoadoutRow,
  formatLoadoutRows,
  formatSlotHeader,
  hpFraction,
  passiveEntries,
} from '../../../src/ui/rules/hudText';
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

const entry = (name: string, level: number, evolved = false) => ({ name, level, evolved });

describe('AC-5: formatLoadoutRow / formatLoadoutRows', () => {
  it('AC-5: a row reads "Name L"', () => {
    expect(formatLoadoutRow(entry('Bash', 3))).toBe('Bash 3');
  });

  it('AC-5: an evolved entry reads "Name ★" with no level', () => {
    expect(formatLoadoutRow(entry('Sonic Wave', 0, true))).toBe('Sonic Wave ★');
    expect(formatLoadoutRow(entry('Sonic Wave', 5, true))).toBe('Sonic Wave ★');
  });

  it('AC-5: owned entries in the given order, one row each', () => {
    expect(formatLoadoutRows([entry('Bolt', 3), entry('Orbit', 1)])).toEqual(['Bolt 3', 'Orbit 1']);
  });

  it('AC-5: level-0 entries are omitted', () => {
    expect(formatLoadoutRows([entry('Bolt', 1), entry('Orbit', 0), entry('Pulse', 2)])).toEqual([
      'Bolt 1',
      'Pulse 2',
    ]);
  });

  it('AC-5: an evolved entry is kept even at level 0', () => {
    expect(formatLoadoutRows([entry('Might', 0), entry('Tension Relax', 0, true)])).toEqual([
      'Tension Relax ★',
    ]);
  });

  it('AC-5: no entries, or only level-0 entries, give no rows', () => {
    expect(formatLoadoutRows([])).toEqual([]);
    expect(formatLoadoutRows([entry('Might', 0)])).toEqual([]);
  });
});

describe('AC-5: formatSlotHeader', () => {
  it('AC-5: "Skills 1/4" and "Passives 0/4"', () => {
    expect(formatSlotHeader('Skills', 1, 4)).toBe('Skills 1/4');
    expect(formatSlotHeader('Passives', 0, 4)).toBe('Passives 0/4');
  });

  it('AC-5: a bench build over the cap reads "Skills 6/4"', () => {
    expect(formatSlotHeader('Skills', 6, 4)).toBe('Skills 6/4');
  });
});

describe('AC-5: passiveEntries', () => {
  const passives = [
    { id: 'swordMastery', name: 'Sword Mastery' },
    { id: 'hpRecovery', name: 'HP Recovery' },
    { id: 'spearMastery', name: 'Spear Mastery' },
  ];

  it('AC-5: catalog order with the levels, evolved false', () => {
    const entries = passiveEntries(
      passives,
      { swordMastery: 2, hpRecovery: 0, spearMastery: 1 },
      {},
    );
    expect(entries.map((e) => [e.name, e.level, e.evolved])).toEqual([
      ['Sword Mastery', 2, false],
      ['HP Recovery', 0, false],
      ['Spear Mastery', 1, false],
    ]);
    expect(formatLoadoutRows(entries)).toEqual(['Sword Mastery 2', 'Spear Mastery 1']);
  });

  it('AC-5: a passive whose evolution is owned shows the evolution name with a star in its own row', () => {
    const entries = passiveEntries(
      passives,
      { swordMastery: 1, hpRecovery: 0, spearMastery: 0 },
      { hpRecovery: 'Tension Relax' },
    );
    expect(formatLoadoutRows(entries)).toEqual(['Sword Mastery 1', 'Tension Relax ★']);
  });

  it('AC-5: no passives owned gives no rows', () => {
    expect(formatLoadoutRows(passiveEntries(passives, {}, {}))).toEqual([]);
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
