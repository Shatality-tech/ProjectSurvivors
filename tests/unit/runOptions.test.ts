import { describe, expect, it } from 'vitest';
import { getRunOptions, setRunOptions } from '../../src/systems/runOptions';
import { isInvincible, setInvincible } from '../../src/systems/invincibility';

describe('run options', () => {
  it('AC-3: default pool is 150', () => {
    expect(getRunOptions().enemyPoolSize).toBe(150);
  });

  it('AC-7: setRunOptions stores pool size and separation', () => {
    setRunOptions({ enemyPoolSize: 300, separation: 'arcade' });
    expect(getRunOptions()).toEqual({ enemyPoolSize: 300, separation: 'arcade' });
    setRunOptions({ enemyPoolSize: 150, separation: 'none' });
  });

  it('AC-7: non-positive or non-integer pool size throws RangeError', () => {
    for (const bad of [0, -1, 1.5, NaN, Infinity]) {
      expect(() => setRunOptions({ enemyPoolSize: bad, separation: 'none' })).toThrow(RangeError);
    }
  });
});

describe('invincibility flag', () => {
  it('AC-2: false by default, settable', () => {
    expect(isInvincible()).toBe(false);
    setInvincible(true);
    expect(isInvincible()).toBe(true);
    setInvincible(false);
    expect(isInvincible()).toBe(false);
  });
});
