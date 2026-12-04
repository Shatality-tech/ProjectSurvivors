import { describe, expect, it } from 'vitest';
import {
  characterFromUrl,
  startLevelFromUrl,
  parseLaunchParams,
  wantsClickToBegin,
  wantsMenu,
} from '../../../src/app/launchParams';
import { CHARACTER_PICKS } from '../../../src/data/characters';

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
  it('AC-3: test=1&class=knight gives knight, class=wizard gives wizard', () => {
    expect(characterFromUrl('?test=1&seed=1&class=knight')).toBe('knight');
    expect(characterFromUrl('?test=1&seed=1&class=wizard')).toBe('wizard');
    expect(characterFromUrl('?class=knight&test=1')).toBe('knight');
  });

  it('owner 2026-12-04: class=wizard still gives wizard although its menu card is locked', () => {
    expect(CHARACTER_PICKS.find((pick) => pick.name === 'Wizard')?.character).toBeNull();
    expect(characterFromUrl('?test=1&class=wizard')).toBe('wizard');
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
      '?class=knight',
      '?class=wizard',
      '?test=0&class=knight',
      '?test=true&class=knight',
      '?test=&class=knight',
      '?seed=1&class=knight',
    ]) {
      expect(characterFromUrl(s)).toBeNull();
    }
  });

  it('AC-3: class is not a LaunchParams field (exact shape unchanged)', () => {
    expect(Object.keys(parseLaunchParams('?test=1&class=knight')).sort()).toEqual(
      ['bench', 'seed', 'seedProvided', 'separation', 'test'].sort(),
    );
  });
});

describe('startLevelFromUrl (slice 19 AC-6)', () => {
  it('AC-6: level=N with test=1 gives N for 2..100 (owner 2026-12-03: 100 to test evolutions)', () => {
    for (const level of [2, 3, 12, 29, 30, 31, 50, 99, 100]) {
      expect(startLevelFromUrl(`?test=1&level=${level}`, false), `level ${level}`).toBe(level);
    }
  });

  it('AC-6: the dev server (devBuild) accepts it without test=1', () => {
    expect(startLevelFromUrl('?level=15', true)).toBe(15);
    expect(startLevelFromUrl('level=15', true)).toBe(15);
  });

  it('AC-6: production ignores level= (no test=1, devBuild false gives level 1)', () => {
    expect(startLevelFromUrl('?level=15', false)).toBe(1);
    expect(startLevelFromUrl('?test=0&level=15', false)).toBe(1);
    expect(startLevelFromUrl('?test=true&level=15', false)).toBe(1);
    expect(startLevelFromUrl('?seed=1&level=15', false)).toBe(1);
  });

  it('AC-6: missing or empty gives 1', () => {
    expect(startLevelFromUrl('', true)).toBe(1);
    expect(startLevelFromUrl('?test=1', false)).toBe(1);
    expect(startLevelFromUrl('?test=1&level=', false)).toBe(1);
  });

  it('AC-6: out of range values are ignored: 0, 1, 101, 1000, negative', () => {
    for (const bad of ['0', '1', '101', '1000', '-5', '-2']) {
      expect(startLevelFromUrl(`?test=1&level=${bad}`, false), bad).toBe(1);
    }
  });

  it('AC-6: non-integers are ignored: 3.5, abc, 1e1, 0x10, NaN, Infinity, 5abc', () => {
    for (const bad of ['3.5', 'abc', '1e1', '0x10', 'NaN', 'Infinity', '5abc']) {
      expect(startLevelFromUrl(`?test=1&level=${bad}`, false), bad).toBe(1);
    }
  });

  it('AC-6: parseLaunchParams keeps its exact shape (no level key)', () => {
    expect(Object.keys(parseLaunchParams('?test=1&level=5')).sort()).toEqual(
      ['bench', 'seed', 'seedProvided', 'separation', 'test'].sort(),
    );
  });
});

describe('class id after the Swordman to Knight rename (slice 19 AC-1)', () => {
  it('AC-1: class=knight gives knight in test mode', () => {
    expect(characterFromUrl('?test=1&seed=1&class=knight')).toBe('knight');
  });

  it('AC-1: class=swordman is an unknown class (null, so the caller falls back to the default)', () => {
    expect(characterFromUrl('?test=1&seed=1&class=swordman')).toBeNull();
  });
});
