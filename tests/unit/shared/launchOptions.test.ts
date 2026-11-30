import { afterEach, describe, expect, it } from 'vitest';
import { ENEMY_SEPARATION, WORLD } from '../../../src/data/world';
import { getLaunchOptions, setLaunchOptions } from '../../../src/shared/launchOptions';

afterEach(() => {
  setLaunchOptions({ enemyPoolSize: WORLD.enemyPoolSize, separation: ENEMY_SEPARATION });
});

describe('launch options', () => {
  it('AC-3: default pool is 150', () => {
    expect(getLaunchOptions().enemyPoolSize).toBe(150);
  });

  it('AC-7: setLaunchOptions stores pool size and separation, the rest keeps its defaults', () => {
    setLaunchOptions({ enemyPoolSize: 300, separation: 'arcade' });
    expect(getLaunchOptions()).toEqual({
      enemyPoolSize: 300,
      projectilePoolSize: 100,
      separation: 'arcade',
      startWithMenu: true,
      startWithClickToBegin: false,
    });
  });

  it('AC-7: non-positive or non-integer pool size throws RangeError', () => {
    for (const bad of [0, -1, 1.5, NaN, Infinity]) {
      expect(() => setLaunchOptions({ enemyPoolSize: bad, separation: 'none' })).toThrow(
        RangeError,
      );
    }
  });

  it('options given as undefined keep their value', () => {
    setLaunchOptions({ separation: undefined, startWithMenu: undefined });
    expect(getLaunchOptions().separation).toBe(ENEMY_SEPARATION);
    expect(getLaunchOptions().startWithMenu).toBe(true);
  });
});
