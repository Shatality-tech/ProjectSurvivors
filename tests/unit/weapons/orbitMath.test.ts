import { describe, expect, it } from 'vitest';
import {
  advancePhase,
  bladeAngle,
  bladeOffset,
  createRehitGate,
} from '../../../src/weapons/rules/orbitMath';

describe('orbit geometry', () => {
  it('AC-1: with count 1, 2, 3 blade k sits at phase + k * 360 / count', () => {
    expect(bladeAngle(0, 0, 1)).toBeCloseTo(0, 9);
    expect([0, 1].map((k) => bladeAngle(0, k, 2))).toEqual([0, 180]);
    const three = [0, 1, 2].map((k) => bladeAngle(0, k, 3));
    expect(three[0]).toBeCloseTo(0, 9);
    expect(three[1]).toBeCloseTo(120, 9);
    expect(three[2]).toBeCloseTo(240, 9);
  });
  it('AC-1: the phase is added to every blade and wraps mod 360', () => {
    expect(bladeAngle(30, 1, 2)).toBeCloseTo(210, 9);
    expect(bladeAngle(300, 1, 2)).toBeCloseTo(120, 9);
  });
  it('AC-1: bladeAngle throws RangeError unless 0 <= index < count', () => {
    expect(() => bladeAngle(0, -1, 3)).toThrow(RangeError);
    expect(() => bladeAngle(0, 3, 3)).toThrow(RangeError);
    expect(() => bladeAngle(0, 0, 0)).toThrow(RangeError);
  });
  it('AC-1: one frame at 180 deg/s advances the phase by 3 degrees', () => {
    expect(advancePhase(0, 180, 1)).toBeCloseTo(3, 9);
  });
  it('AC-1: 30 frames at 180 deg/s advance 90 degrees; 0 frames advance nothing', () => {
    expect(advancePhase(0, 180, 30)).toBeCloseTo(90, 9);
    expect(advancePhase(42, 180, 0)).toBeCloseTo(42, 9);
  });
  it('AC-1: the phase wraps below 360', () => {
    expect(advancePhase(358, 180, 1)).toBeCloseTo(1, 9);
    const wrapped = advancePhase(0, 180, 119);
    expect(wrapped).toBeGreaterThanOrEqual(0);
    expect(wrapped).toBeLessThan(360);
  });
  it('AC-1: 225 deg/s (Orbit L5) advances 3.75 degrees per frame', () => {
    expect(advancePhase(0, 225, 1)).toBeCloseTo(3.75, 9);
  });
  it('AC-1: bladeOffset is radius * (cos, sin); +y is down so a growing angle is clockwise', () => {
    const out = { x: 0, y: 0 };
    expect(bladeOffset(0, 70, out)).toBe(out);
    expect(out.x).toBeCloseTo(70, 9);
    expect(out.y).toBeCloseTo(0, 9);
    bladeOffset(90, 70, out);
    expect(out.x).toBeCloseTo(0, 9);
    expect(out.y).toBeCloseTo(70, 9);
    bladeOffset(180, 90, out);
    expect(out.x).toBeCloseTo(-90, 9);
    expect(out.y).toBeCloseTo(0, 9);
    bladeOffset(270, 10, out);
    expect(out.y).toBeCloseTo(-10, 9);
  });
});

describe('RehitGate', () => {
  it('AC-1: the first hit on a life is allowed', () => {
    const gate = createRehitGate(4);
    expect(gate.tryHit(0, 1, 0, 500)).toBe(true);
  });
  it('AC-1: the same slot and life 499 ms later is refused', () => {
    const gate = createRehitGate(4);
    expect(gate.tryHit(0, 1, 1000, 500)).toBe(true);
    expect(gate.tryHit(0, 1, 1499, 500)).toBe(false);
  });
  it('AC-1: at exactly 500 ms the hit is allowed again', () => {
    const gate = createRehitGate(4);
    gate.tryHit(0, 1, 1000, 500);
    expect(gate.tryHit(0, 1, 1500, 500)).toBe(true);
  });
  it('AC-1: a refused attempt does not restart the interval', () => {
    const gate = createRehitGate(4);
    gate.tryHit(0, 1, 0, 500);
    expect(gate.tryHit(0, 1, 400, 500)).toBe(false);
    expect(gate.tryHit(0, 1, 500, 500)).toBe(true);
  });
  it('AC-1: a new life in the same slot is allowed at once', () => {
    const gate = createRehitGate(4);
    gate.tryHit(2, 7, 100, 500);
    expect(gate.tryHit(2, 8, 101, 500)).toBe(true);
  });
  it('AC-1: slots are independent', () => {
    const gate = createRehitGate(4);
    gate.tryHit(0, 1, 0, 500);
    expect(gate.tryHit(1, 1, 1, 500)).toBe(true);
  });
  it('AC-1: a shorter interval (Haste) is honoured', () => {
    const gate = createRehitGate(2);
    gate.tryHit(0, 1, 0, 300);
    expect(gate.tryHit(0, 1, 299, 300)).toBe(false);
    expect(gate.tryHit(0, 1, 300, 300)).toBe(true);
  });
  it('AC-1: reset forgets all hits', () => {
    const gate = createRehitGate(2);
    gate.tryHit(0, 1, 0, 500);
    gate.reset();
    expect(gate.tryHit(0, 1, 10, 500)).toBe(true);
  });
});
