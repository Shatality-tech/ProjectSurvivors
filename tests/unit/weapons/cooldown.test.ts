import { describe, expect, it } from 'vitest';
import { createCooldown } from '../../../src/weapons/rules/cooldown';

describe('cooldown gate', () => {
  it('AC-1: ready at start: tryFire(0) is true', () => {
    expect(createCooldown(800).tryFire(0)).toBe(true);
  });
  it('AC-1: tryFire(799) after a fire at 0 is false, tryFire(800) is true', () => {
    const gate = createCooldown(800);
    expect(gate.tryFire(0)).toBe(true);
    expect(gate.tryFire(799)).toBe(false);
    expect(gate.tryFire(800)).toBe(true);
  });
  it('AC-1: a late fire at 1700 is true, then 2499 is false (no catch-up burst)', () => {
    const gate = createCooldown(800);
    gate.tryFire(0);
    expect(gate.tryFire(1700)).toBe(true);
    expect(gate.tryFire(2499)).toBe(false);
    expect(gate.tryFire(2500)).toBe(true);
  });
  it('AC-1: reset() makes tryFire(0) true again', () => {
    const gate = createCooldown(800);
    gate.tryFire(0);
    expect(gate.tryFire(10)).toBe(false);
    gate.reset();
    expect(gate.tryFire(0)).toBe(true);
  });
  it('AC-1: isReady does not record a fire; a rejected tryFire does not restart the window', () => {
    const gate = createCooldown(800);
    expect(gate.isReady(0)).toBe(true);
    expect(gate.isReady(0)).toBe(true);
    gate.tryFire(0);
    expect(gate.isReady(799)).toBe(false);
    expect(gate.isReady(800)).toBe(true);
    gate.tryFire(500);
    expect(gate.tryFire(800)).toBe(true);
  });
  it('AC-2: setDuration(640) after a fire at 0 keeps the last fire: 639 false, 640 true', () => {
    const gate = createCooldown(800);
    expect(gate.tryFire(0)).toBe(true);
    gate.setDuration(640);
    expect(gate.tryFire(639)).toBe(false);
    expect(gate.tryFire(640)).toBe(true);
  });
  it('AC-2: setDuration to a longer time delays the next fire', () => {
    const gate = createCooldown(400);
    gate.tryFire(0);
    gate.setDuration(1000);
    expect(gate.isReady(999)).toBe(false);
    expect(gate.isReady(1000)).toBe(true);
  });
  it('AC-2: setDuration must be finite and > 0, else RangeError', () => {
    const gate = createCooldown(800);
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => gate.setDuration(bad)).toThrow(RangeError);
    }
    gate.tryFire(0);
    expect(gate.tryFire(799)).toBe(false);
    expect(gate.tryFire(800)).toBe(true);
  });
  it('AC-1: cooldownMs must be finite and > 0, else RangeError', () => {
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => createCooldown(bad)).toThrow(RangeError);
    }
  });
});
