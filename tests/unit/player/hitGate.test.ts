import { describe, expect, it } from 'vitest';
import { createHitGate } from '../../../src/player/rules/hitGate';

describe('hit gate', () => {
  it('AC-1: first tryHit(0) is true', () => {
    expect(createHitGate(500).tryHit(0)).toBe(true);
  });

  it('AC-1: tryHit(499) after a hit at 0 is false, tryHit(500) is true', () => {
    const gate = createHitGate(500);
    expect(gate.tryHit(0)).toBe(true);
    expect(gate.tryHit(499)).toBe(false);
    expect(gate.tryHit(500)).toBe(true);
  });

  it('AC-1: a rejected hit does not restart the window', () => {
    const gate = createHitGate(500);
    gate.tryHit(0);
    gate.tryHit(400);
    expect(gate.tryHit(500)).toBe(true);
  });

  it('AC-1: isInvulnerable(700) true and isInvulnerable(1000) false after hits at 0 and 500', () => {
    const gate = createHitGate(500);
    gate.tryHit(0);
    gate.tryHit(500);
    expect(gate.isInvulnerable(700)).toBe(true);
    expect(gate.isInvulnerable(1000)).toBe(false);
  });

  it('AC-1: not invulnerable before any hit', () => {
    expect(createHitGate(500).isInvulnerable(0)).toBe(false);
  });

  it('AC-1: reset() makes tryHit(0) true again', () => {
    const gate = createHitGate(500);
    gate.tryHit(0);
    expect(gate.tryHit(0)).toBe(false);
    gate.reset();
    expect(gate.isInvulnerable(0)).toBe(false);
    expect(gate.tryHit(0)).toBe(true);
  });

  it('AC-1: window of 0 never blocks; negative or non-finite window throws RangeError', () => {
    const gate = createHitGate(0);
    expect(gate.tryHit(10)).toBe(true);
    expect(gate.tryHit(10)).toBe(true);
    for (const bad of [-1, NaN, Infinity]) {
      expect(() => createHitGate(bad)).toThrow(RangeError);
    }
  });
});
