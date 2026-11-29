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
    expect(parseLaunchParams('?test=1&seed=7')).toEqual({ test: true, seed: 7 });
    for (const s of ['', '?test=0', '?test=true', '?test=', '?test=11', '?seed=7']) {
      expect(parseLaunchParams(s).test).toBe(false);
    }
  });

  it('AC-2: accepts search without leading question mark', () => {
    expect(parseLaunchParams('test=1&seed=9')).toEqual({ test: true, seed: 9 });
  });
});
