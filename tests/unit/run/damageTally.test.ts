import { describe, expect, it } from 'vitest';
import { DamageTally, formatDamageRows } from '../../../src/run/rules/damageTally';
import { damageSourceName } from '../../../src/run/damageSources';

// Slice 42d (docs/slices/42d-passive-looks-damage-table-close.md) AC-1 (tally) and AC-2 (table text).

const NAMES: Record<string, { name: string; evolved: boolean }> = {
  bash: { name: 'Bash', evolved: false },
  pierce: { name: 'Pierce', evolved: false },
  sonicWave: { name: 'Sonic Wave', evolved: true },
  burn: { name: 'Burn', evolved: false },
  poison: { name: 'Poison', evolved: false },
};
const nameOf = (source: string) => NAMES[source] ?? { name: source, evolved: false };

describe('DamageTally', () => {
  it('AC-1: starts empty with a grand total of 0', () => {
    const tally = new DamageTally();
    expect(tally.rows()).toEqual([]);
    expect(tally.grandTotal).toBe(0);
  });

  it('AC-1: add sums per source and grandTotal sums everything', () => {
    const tally = new DamageTally();
    tally.add('bash', 10);
    tally.add('pierce', 4);
    tally.add('bash', 2.5);
    expect(tally.rows()).toEqual([
      { source: 'bash', total: 12.5 },
      { source: 'pierce', total: 4 },
    ]);
    expect(tally.grandTotal).toBeCloseTo(16.5, 9);
  });

  it('AC-1: rows are sorted by total, descending, whatever the insertion order', () => {
    const tally = new DamageTally();
    tally.add('bash', 5);
    tally.add('pierce', 50);
    tally.add('burn', 20);
    expect(tally.rows().map((row) => row.source)).toEqual(['pierce', 'burn', 'bash']);
  });

  it('AC-1: ties are ordered by first hit, not by later hits', () => {
    const tally = new DamageTally();
    tally.add('pierce', 3); // first hit
    tally.add('bash', 10); // second source, first hit later
    tally.add('pierce', 7); // pierce reaches 10 last: still first by first-hit order
    expect(tally.rows().map((row) => row.source)).toEqual(['pierce', 'bash']);
  });

  it('AC-1: a source that overtakes another moves ahead of it', () => {
    const tally = new DamageTally();
    tally.add('bash', 10);
    tally.add('pierce', 5);
    tally.add('pierce', 6);
    expect(tally.rows().map((row) => row.source)).toEqual(['pierce', 'bash']);
  });

  it('AC-1: rows() is a snapshot: mutating it does not change the tally', () => {
    const tally = new DamageTally();
    tally.add('bash', 10);
    const rows = tally.rows();
    rows[0]!.total = 999;
    rows.push({ source: 'junk', total: 1 });
    expect(tally.rows()).toEqual([{ source: 'bash', total: 10 }]);
  });

  it('AC-1: a fresh tally has no memory of another one (no reset: one per run)', () => {
    const first = new DamageTally();
    first.add('bash', 10);
    expect(new DamageTally().rows()).toEqual([]);
    expect('reset' in first).toBe(false);
  });

  it('AC-1: overkill is the caller job: a huge amount is summed as given', () => {
    const tally = new DamageTally();
    tally.add('bash', 1_000_000);
    expect(tally.grandTotal).toBe(1_000_000);
  });
});

describe('formatDamageRows', () => {
  it('AC-2: no rows gives only "No damage dealt"', () => {
    expect(formatDamageRows([], nameOf, 8)).toEqual(['No damage dealt']);
  });

  it('AC-2: one row reads "Name  total  100%" with a thousands separator', () => {
    expect(formatDamageRows([{ source: 'bash', total: 12345 }], nameOf, 8)).toEqual([
      'Bash  12,345  100%',
    ]);
  });

  it('AC-2: totals are rounded to an integer and get "," every 3 digits', () => {
    const rows = formatDamageRows(
      [
        { source: 'bash', total: 1234567.6 },
        { source: 'pierce', total: 999.4 },
        { source: 'burn', total: 1000 },
        { source: 'poison', total: 12 },
      ],
      nameOf,
      8,
    );
    expect(rows[0]).toContain('1,234,568');
    expect(rows[1]).toContain('999');
    expect(rows[1]).not.toContain('999.4');
    expect(rows[2]).toContain('1,000');
    expect(rows[3]).toMatch(/ 12 /);
  });

  it('AC-2: shares are rounded to an integer of the total of all rows', () => {
    const rows = formatDamageRows(
      [
        { source: 'bash', total: 2 },
        { source: 'pierce', total: 1 },
      ],
      nameOf,
      8,
    );
    expect(rows[0]).toMatch(/67%$/);
    expect(rows[1]).toMatch(/33%$/);
  });

  it('AC-2: 12,345 of 30,110 is 41%', () => {
    const rows = formatDamageRows(
      [
        { source: 'bash', total: 12345 },
        { source: 'pierce', total: 17765 },
      ],
      nameOf,
      8,
    );
    expect(rows[1]).toMatch(/59%$/);
    expect(rows[0]).toMatch(/41%$/);
  });

  it('AC-2: an evolution shows "Name ★", a plain skill does not', () => {
    const rows = formatDamageRows(
      [
        { source: 'sonicWave', total: 100 },
        { source: 'bash', total: 50 },
      ],
      nameOf,
      8,
    );
    expect(rows[0]).toContain('Sonic Wave ★');
    expect(rows[1]).not.toContain('★');
  });

  it('AC-2: row order is the order given', () => {
    const rows = formatDamageRows(
      [
        { source: 'pierce', total: 9 },
        { source: 'bash', total: 1 },
      ],
      nameOf,
      8,
    );
    expect(rows[0]).toContain('Pierce');
    expect(rows[1]).toContain('Bash');
  });

  it('AC-2: rows beyond maxRows are summed into one "Other" row', () => {
    const sources = ['bash', 'pierce', 'sonicWave', 'burn', 'poison'];
    const rows = formatDamageRows(
      sources.map((source, index) => ({ source, total: 100 - index * 10 })),
      nameOf,
      3,
    );
    expect(rows).toHaveLength(4);
    expect(rows[3]).toContain('Other');
    expect(rows[3]).toMatch(/Other\s+130\s/); // 70 + 60
  });

  it('AC-2: the Other row holds the exact sum of the hidden rows and its share', () => {
    const rows = formatDamageRows(
      [
        { source: 'bash', total: 500 },
        { source: 'pierce', total: 300 },
        { source: 'burn', total: 150 },
        { source: 'poison', total: 50 },
      ],
      nameOf,
      2,
    );
    expect(rows).toHaveLength(3);
    expect(rows[2]).toMatch(/Other\s+200\s+20%$/);
  });

  it('AC-2: exactly maxRows rows have no Other row; maxRows + 1 does', () => {
    const make = (count: number) =>
      Array.from({ length: count }, (_, index) => ({
        source: `s${index}`,
        total: 100 - index,
      }));
    expect(formatDamageRows(make(8), nameOf, 8)).toHaveLength(8);
    expect(formatDamageRows(make(8), nameOf, 8).join('\n')).not.toContain('Other');
    const nine = formatDamageRows(make(9), nameOf, 8);
    expect(nine).toHaveLength(9);
    expect(nine[8]).toContain('Other');
  });

  it('AC-2: names are padded to one column so the numbers end at the same position (★ counted)', () => {
    const rows = formatDamageRows(
      [
        { source: 'sonicWave', total: 123456 },
        { source: 'pierce', total: 7890 },
        { source: 'bash', total: 12 },
      ],
      nameOf,
      8,
    );
    // Where the gap before the share starts, i.e. the end of the right-aligned number.
    const numberEnds = rows.map((row) => row.search(/\s+\d+%$/));
    expect(new Set(numberEnds).size).toBe(1);
    // The longest name ("Sonic Wave ★", ★ counted) is followed by the two-space gap and its number.
    expect(rows[0]).toMatch(/^Sonic Wave ★ {2}123,456 {2}\d+%$/);
    // Shorter names are padded to that column.
    expect(rows[2]!.startsWith('Bash')).toBe(true);
    expect(rows[2]!.search(/\s12\s/)).toBeGreaterThan('Bash'.length + 1);
  });
});

describe('zero-damage sources and unknown names', () => {
  it('AC-1: a source with total 0 has no row', () => {
    const onlyZero = new DamageTally();
    onlyZero.add('bash', 0);
    expect(onlyZero.rows()).toEqual([]);
    expect(onlyZero.grandTotal).toBe(0);
    expect(formatDamageRows(onlyZero.rows(), nameOf, 8)).toEqual(['No damage dealt']);

    const mixed = new DamageTally();
    mixed.add('bash', 0);
    mixed.add('pierce', 5);
    expect(mixed.rows()).toEqual([{ source: 'pierce', total: 5 }]);
  });

  it('AC-2: an unknown source shows its raw id', () => {
    expect(() => damageSourceName('notASource')).not.toThrow();
    expect(damageSourceName('notASource').name).toBe('notASource');
  });
});
