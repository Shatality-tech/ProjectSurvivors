import { describe, expect, it } from 'vitest';
import { chaseVelocity, isBeyondRadius, pointOnRing } from '../../../src/enemies/rules/enemyMotion';

describe('chaseVelocity', () => {
  it('AC-1: enemy at (100,0) chasing player at origin at 70 gives (-70, 0)', () => {
    const v = chaseVelocity(100, 0, 0, 0, 70, { x: 0, y: 0 });
    expect(v.x).toBeCloseTo(-70, 9);
    expect(v.y).toBeCloseTo(0, 9);
  });

  it('AC-1: enemy at (3,4), player origin, speed 10 gives (-6, -8)', () => {
    const v = chaseVelocity(3, 4, 0, 0, 10, { x: 0, y: 0 });
    expect(v.x).toBeCloseTo(-6, 9);
    expect(v.y).toBeCloseTo(-8, 9);
  });

  it('AC-1: enemy exactly on the player gives (0,0), no NaN', () => {
    const v = chaseVelocity(5, 5, 5, 5, 70, { x: 9, y: 9 });
    expect(v.x).toBe(0);
    expect(v.y).toBe(0);
    expect(Number.isNaN(v.x) || Number.isNaN(v.y)).toBe(false);
  });

  it('AC-1: writes into the passed out object and returns it', () => {
    const out = { x: 0, y: 0 };
    const result = chaseVelocity(0, 100, 0, 0, 50, out);
    expect(result).toBe(out);
    expect(out.y).toBeCloseTo(-50, 9);
  });

  it('AC-1: velocity length equals speed in a diagonal case', () => {
    const v = chaseVelocity(-30, 70, 12, -9, 115, { x: 0, y: 0 });
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(115, 9);
  });
});

describe('isBeyondRadius', () => {
  it('AC-1: distance 900.01 is beyond 900', () => {
    expect(isBeyondRadius(900.01, 0, 0, 0, 900)).toBe(true);
  });

  it('AC-1: exactly 900 is not beyond', () => {
    expect(isBeyondRadius(900, 0, 0, 0, 900)).toBe(false);
    expect(isBeyondRadius(0, -900, 0, 0, 900)).toBe(false);
  });

  it('AC-1: 899 is not beyond', () => {
    expect(isBeyondRadius(899, 0, 0, 0, 900)).toBe(false);
  });

  it('AC-1: distance is measured from the player, not the origin', () => {
    expect(isBeyondRadius(1100, 50, 300, 50, 900)).toBe(false);
    expect(isBeyondRadius(1201, 50, 300, 50, 900)).toBe(true);
  });
});

describe('pointOnRing', () => {
  it('AC-1: centre (10,20), radius 600, angle 0 gives (610, 20)', () => {
    const p = pointOnRing(10, 20, 600, 0, { x: 0, y: 0 });
    expect(p.x).toBeCloseTo(610, 9);
    expect(p.y).toBeCloseTo(20, 9);
  });

  it('AC-1: angle pi/2 gives (10, 620) within 1e-9', () => {
    const p = pointOnRing(10, 20, 600, Math.PI / 2, { x: 0, y: 0 });
    expect(Math.abs(p.x - 10)).toBeLessThanOrEqual(1e-9);
    expect(Math.abs(p.y - 620)).toBeLessThanOrEqual(1e-9);
  });

  it('AC-1: writes into out and returns it; every point is radius away', () => {
    const out = { x: 0, y: 0 };
    const p = pointOnRing(-5, 7, 600, 2.3, out);
    expect(p).toBe(out);
    expect(Math.hypot(out.x + 5, out.y - 7)).toBeCloseTo(600, 9);
  });
});
