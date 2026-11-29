import { describe, expect, it } from 'vitest';
import { parseLaunchParams } from '../../src/util/launchParams';

describe('launch params', () => {
  it('AC-2: seed=42 gives 42', () => {
    expect(parseLaunchParams('?seed=42').seed).toBe(42);
  });

  it('AC-2: boundary seeds 0 and 4294967295 are accepted', () => {
    expect(parseLaunchParams('?seed=0').seed).toBe(0);
    expect(parseLaunchParams('?seed=4294967295').seed).toBe(4294967295);
  });

  it('AC-2: missing, abc, -5, 3.5, > 4294967295, empty fall back to 1', () => {
    for (const s of [
      '',
      '?',
      '?test=1',
      '?seed=abc',
      '?seed=-5',
      '?seed=3.5',
      '?seed=4294967296',
      '?seed=',
    ]) {
      expect(parseLaunchParams(s).seed).toBe(1);
    }
  });

  it('AC-2: test is on only for test=1', () => {
    expect(parseLaunchParams('?test=1').test).toBe(true);
    expect(parseLaunchParams('?test=1&seed=7')).toEqual({
      test: true,
      seed: 7,
      bench: false,
      separation: null,
      seedProvided: true,
    });
    for (const s of ['', '?test=0', '?test=true', '?test=', '?test=11', '?seed=7']) {
      expect(parseLaunchParams(s).test).toBe(false);
    }
  });

  it('AC-2: accepts search without leading question mark', () => {
    expect(parseLaunchParams('test=1&seed=9')).toEqual({
      test: true,
      seed: 9,
      bench: false,
      separation: null,
      seedProvided: true,
    });
  });
});

describe('launch params (slice 03)', () => {
  it('AC-7: bench=1&sep=arcade gives bench true and separation arcade', () => {
    const params = parseLaunchParams('?test=1&bench=1&sep=arcade');
    expect(params.bench).toBe(true);
    expect(params.separation).toBe('arcade');
  });

  it('AC-7: sep=none is accepted; sep=foo and missing give null', () => {
    expect(parseLaunchParams('?sep=none').separation).toBe('none');
    expect(parseLaunchParams('?sep=foo').separation).toBeNull();
    expect(parseLaunchParams('').separation).toBeNull();
  });

  it('AC-7: bench defaults to false and is on only for bench=1', () => {
    expect(parseLaunchParams('').bench).toBe(false);
    expect(parseLaunchParams('?bench=0').bench).toBe(false);
    expect(parseLaunchParams('?bench=true').bench).toBe(false);
    expect(parseLaunchParams('?bench=1').bench).toBe(true);
  });

  it('AC-3: seed=42 gives seedProvided true', () => {
    const params = parseLaunchParams('?seed=42');
    expect(params.seedProvided).toBe(true);
    expect(params.seed).toBe(42);
  });

  it('AC-3: seed=0 and the maximum seed count as provided', () => {
    expect(parseLaunchParams('?seed=0').seedProvided).toBe(true);
    expect(parseLaunchParams('?seed=4294967295').seedProvided).toBe(true);
  });

  it('AC-3: no seed, seed=abc and seed=4294967296 give seedProvided false and seed 1', () => {
    for (const s of ['', '?test=1', '?seed=abc', '?seed=4294967296']) {
      const params = parseLaunchParams(s);
      expect(params.seedProvided).toBe(false);
      expect(params.seed).toBe(1);
    }
  });
});
