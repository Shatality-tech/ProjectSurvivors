import { describe, expect, it } from 'vitest';
import { createCooldown } from '../../../src/skills/rules/cooldown';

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

describe('cooldown readyAtMs (slice 17, Endure state)', () => {
  it('AC-4: is 0 when the gate never fired', () => {
    expect(createCooldown(12000).readyAtMs()).toBe(0);
  });

  it('AC-4: is the last fire plus the duration after a fire', () => {
    const gate = createCooldown(12000);
    gate.tryFire(500);
    expect(gate.readyAtMs()).toBe(12500);
    expect(gate.isReady(12499)).toBe(false);
    expect(gate.isReady(12500)).toBe(true);
  });

  it('AC-4: a rejected tryFire does not move it', () => {
    const gate = createCooldown(1000);
    gate.tryFire(0);
    expect(gate.tryFire(400)).toBe(false);
    expect(gate.readyAtMs()).toBe(1000);
  });

  it('AC-4: follows setDuration (the last fire is kept)', () => {
    const gate = createCooldown(12000);
    gate.tryFire(1000);
    gate.setDuration(9600);
    expect(gate.readyAtMs()).toBe(10600);
  });

  it('AC-4: reset() returns it to 0', () => {
    const gate = createCooldown(800);
    gate.tryFire(300);
    gate.reset();
    expect(gate.readyAtMs()).toBe(0);
  });

  it('AC-4: a fire at run time 0 reads as the duration, not as never fired', () => {
    const gate = createCooldown(800);
    gate.tryFire(0);
    expect(gate.readyAtMs()).toBe(800);
  });
});
