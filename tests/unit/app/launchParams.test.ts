import { describe, expect, it } from 'vitest';
import {
  characterFromUrl,
  parseLaunchParams,
  wantsClickToBegin,
  wantsMenu,
} from '../../../src/app/launchParams';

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

describe('wantsMenu (slice 08)', () => {
  it('AC-3: production URLs (no test=1) show the menu', () => {
    for (const s of ['', '?', '?seed=5', '?bench=1', '?test=0', '?test=true']) {
      expect(wantsMenu(s)).toBe(true);
    }
  });

  it('AC-3: test=1 boots straight into the game', () => {
    for (const s of ['?test=1', '?test=1&seed=1', '?test=1&bench=1&seed=1', 'test=1']) {
      expect(wantsMenu(s)).toBe(false);
    }
  });

  it('AC-3: test=1&menu=1 shows the menu; menu=0 and menu=true do not', () => {
    expect(wantsMenu('?test=1&seed=1&menu=1')).toBe(true);
    expect(wantsMenu('?menu=1&test=1')).toBe(true);
    expect(wantsMenu('?test=1&menu=0')).toBe(false);
    expect(wantsMenu('?test=1&menu=true')).toBe(false);
  });

  it('AC-3: wantsMenu is not a LaunchParams field', () => {
    expect(Object.keys(parseLaunchParams('?test=1&menu=1')).sort()).toEqual(
      ['bench', 'seed', 'seedProvided', 'separation', 'test'].sort(),
    );
  });
});

describe('wantsClickToBegin (slice 12)', () => {
  it('AC-6: production URLs (no test=1) want the click-to-begin screen', () => {
    for (const s of ['', '?', '?seed=5', '?bench=1', '?test=0', '?test=true', '?menu=1']) {
      expect(wantsClickToBegin(s)).toBe(true);
    }
  });

  it('AC-6: test=1 skips click-to-begin, with or without menu=1', () => {
    for (const s of ['?test=1', '?test=1&seed=1', '?test=1&menu=1', '?menu=1&test=1', 'test=1']) {
      expect(wantsClickToBegin(s)).toBe(false);
    }
  });

  it('AC-6: wantsClickToBegin is not a LaunchParams field', () => {
    expect(Object.keys(parseLaunchParams('?test=1')).sort()).toEqual(
      ['bench', 'seed', 'seedProvided', 'separation', 'test'].sort(),
    );
  });
});

describe('characterFromUrl (slice 16)', () => {
  it('AC-3: test=1&class=swordman gives swordman, class=wizard gives wizard', () => {
    expect(characterFromUrl('?test=1&seed=1&class=swordman')).toBe('swordman');
    expect(characterFromUrl('?test=1&seed=1&class=wizard')).toBe('wizard');
    expect(characterFromUrl('?class=swordman&test=1')).toBe('swordman');
  });

  it('AC-3: an absent class param gives null', () => {
    for (const s of ['', '?', '?test=1', '?test=1&seed=1', '?test=1&class=']) {
      expect(characterFromUrl(s)).toBeNull();
    }
  });

  it('AC-3: unknown, locked and prototype-key values give null', () => {
    for (const value of ['archer', 'thief', 'nope', 'toString', 'constructor', '__proto__', '1']) {
      expect(characterFromUrl(`?test=1&class=${value}`)).toBeNull();
    }
  });

  it('AC-3: without test=1 the param is ignored (production always goes through the menu)', () => {
    for (const s of [
      '?class=swordman',
      '?class=wizard',
      '?test=0&class=swordman',
      '?test=true&class=swordman',
      '?test=&class=swordman',
      '?seed=1&class=swordman',
    ]) {
      expect(characterFromUrl(s)).toBeNull();
    }
  });

  it('AC-3: class is not a LaunchParams field (exact shape unchanged)', () => {
    expect(Object.keys(parseLaunchParams('?test=1&class=swordman')).sort()).toEqual(
      ['bench', 'seed', 'seedProvided', 'separation', 'test'].sort(),
    );
  });
});
