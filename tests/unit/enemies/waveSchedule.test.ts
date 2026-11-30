import { describe, expect, it } from 'vitest';
import {
  pickWeighted,
  soleType,
  waveAt,
  type EnemyMix,
  type WaveRow,
} from '../../../src/enemies/rules/waveSchedule';

// Logic functions take the rows as an argument (logic never imports data), so the tests use their own
// table with the same start times as design-numbers section 4.
const mix = (walker: number, swarmer: number, brute: number): EnemyMix => ({
  walker,
  swarmer,
  brute,
});
const ROWS: readonly WaveRow[] = [
  { startMs: 0, spawnsPerSecond: 1.0, maxAlive: 20, mix: mix(100, 0, 0) },
  { startMs: 30000, spawnsPerSecond: 1.5, maxAlive: 35, mix: mix(70, 30, 0) },
  { startMs: 60000, spawnsPerSecond: 3.0, maxAlive: 70, mix: mix(50, 50, 0) },
  { startMs: 120000, spawnsPerSecond: 3.5, maxAlive: 100, mix: mix(40, 40, 20) },
  { startMs: 180000, spawnsPerSecond: 5.0, maxAlive: 150, mix: mix(30, 45, 25) },
  { startMs: 240000, spawnsPerSecond: 5.0, maxAlive: 150, mix: mix(30, 50, 20) },
];

describe('waveAt', () => {
  const cases: [number, number][] = [
    [0, 0],
    [29999, 0],
    [30000, 1],
    [59999, 1],
    [60000, 2],
    [119999, 2],
    [120000, 3],
    [179999, 3],
    [180000, 4],
    [239999, 4],
    [240000, 5],
    [299999, 5],
    [400000, 5],
  ];
  for (const [elapsedMs, rowIndex] of cases) {
    it(`AC-1: waveAt(${elapsedMs}) is row ${rowIndex}`, () => {
      expect(waveAt(ROWS, elapsedMs)).toBe(ROWS[rowIndex]);
    });
  }

  it('AC-1: negative or non-finite elapsed time throws RangeError', () => {
    for (const bad of [
      -1,
      -0.001,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ]) {
      expect(() => waveAt(ROWS, bad)).toThrow(RangeError);
    }
  });

  it('AC-1: empty rows or a first row not starting at 0 throw RangeError', () => {
    expect(() => waveAt([], 0)).toThrow(RangeError);
    const late: readonly WaveRow[] = [{ ...ROWS[0]!, startMs: 1000 }];
    expect(() => waveAt(late, 5000)).toThrow(RangeError);
  });

  it('AC-1: a single row applies forever', () => {
    const only: readonly WaveRow[] = [ROWS[0]!];
    expect(waveAt(only, 0)).toBe(ROWS[0]);
    expect(waveAt(only, 1e9)).toBe(ROWS[0]);
  });
});

describe('pickWeighted', () => {
  const m = mix(30, 50, 20);
  const cases: [number, string][] = [
    [0, 'walker'],
    [29.99, 'walker'],
    [30, 'swarmer'],
    [79.99, 'swarmer'],
    [80, 'brute'],
    [99.99, 'brute'],
  ];
  for (const [roll, expected] of cases) {
    it(`AC-1: roll ${roll} picks ${expected}`, () => {
      expect(pickWeighted(m, roll)).toBe(expected);
    });
  }

  it('AC-1: zero weights are never picked', () => {
    const noSwarmer = mix(40, 0, 60);
    for (let roll = 0; roll < 100; roll += 0.5) {
      expect(pickWeighted(noSwarmer, roll)).not.toBe('swarmer');
    }
    expect(pickWeighted(noSwarmer, 39.99)).toBe('walker');
    expect(pickWeighted(noSwarmer, 40)).toBe('brute');
    expect(pickWeighted(mix(0, 100, 0), 0)).toBe('swarmer');
    expect(pickWeighted(mix(0, 0, 100), 0)).toBe('brute');
    expect(pickWeighted(mix(0, 0, 100), 99.99)).toBe('brute');
  });

  it('AC-1: roll outside [0, total) or non-finite throws RangeError', () => {
    for (const bad of [-0.01, 100, 100.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => pickWeighted(m, bad)).toThrow(RangeError);
    }
  });
});

describe('soleType', () => {
  it('AC-1: returns the only type with weight > 0', () => {
    expect(soleType(mix(100, 0, 0))).toBe('walker');
    expect(soleType(mix(0, 100, 0))).toBe('swarmer');
    expect(soleType(mix(0, 0, 100))).toBe('brute');
  });

  it('AC-1: returns null when several types have weight > 0', () => {
    expect(soleType(mix(70, 30, 0))).toBeNull();
    expect(soleType(mix(30, 50, 20))).toBeNull();
    expect(soleType(mix(0, 50, 50))).toBeNull();
  });
});
