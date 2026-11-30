import { describe, expect, it } from 'vitest';
import { createPauseState } from '../../../src/run/rules/pauseState';

describe('pause state', () => {
  it('AC-1: starts running with reason null and not ended', () => {
    const pauseState = createPauseState();
    expect(pauseState.reason).toBeNull();
    expect(pauseState.ended).toBe(false);
  });
  it('AC-1: pause(levelUp) succeeds; a second pause(menu) is refused and the reason stays', () => {
    const pauseState = createPauseState();
    expect(pauseState.pause('levelUp')).toBe(true);
    expect(pauseState.reason).toBe('levelUp');
    expect(pauseState.pause('menu')).toBe(false);
    expect(pauseState.reason).toBe('levelUp');
  });
  it('AC-1: resume with the wrong reason is refused; with the right reason it runs again', () => {
    const pauseState = createPauseState();
    pauseState.pause('levelUp');
    expect(pauseState.resume('menu')).toBe(false);
    expect(pauseState.reason).toBe('levelUp');
    expect(pauseState.resume('levelUp')).toBe(true);
    expect(pauseState.reason).toBeNull();
  });
  it('AC-1: pause(menu) then resume(menu) runs again', () => {
    const pauseState = createPauseState();
    expect(pauseState.pause('menu')).toBe(true);
    expect(pauseState.reason).toBe('menu');
    expect(pauseState.resume('menu')).toBe(true);
    expect(pauseState.reason).toBeNull();
  });
  it('AC-1: resume while running returns false', () => {
    const pauseState = createPauseState();
    expect(pauseState.resume('menu')).toBe(false);
    expect(pauseState.resume('levelUp')).toBe(false);
  });
  it('AC-1: pausing twice with the same reason is refused the second time', () => {
    const pauseState = createPauseState();
    expect(pauseState.pause('menu')).toBe(true);
    expect(pauseState.pause('menu')).toBe(false);
  });
  it('AC-1: end() makes every later pause return false', () => {
    const pauseState = createPauseState();
    pauseState.end();
    expect(pauseState.ended).toBe(true);
    expect(pauseState.pause('levelUp')).toBe(false);
    expect(pauseState.pause('menu')).toBe(false);
    expect(pauseState.reason).toBeNull();
  });
  it('AC-1: end() while paused clears the reason', () => {
    const pauseState = createPauseState();
    pauseState.pause('menu');
    pauseState.end();
    expect(pauseState.reason).toBeNull();
    expect(pauseState.pause('menu')).toBe(false);
  });
});
