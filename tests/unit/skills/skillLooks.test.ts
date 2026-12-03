import { describe, expect, it } from 'vitest';
import {
  chopRisePx,
  fadeAlpha,
  pulseScale,
  swingAngleDeg,
} from '../../../src/skills/rules/skillLooks';

// Slice 17b AC-1 (Bash swing angle and slash fade) and AC-4 (Endure aura pulse): pure formulas.

describe('AC-1: swingAngleDeg(strikeAngle, elapsed, duration, sweep)', () => {
  it('AC-1: starts at strike angle - 60 for a 120 degree sweep', () => {
    expect(swingAngleDeg(0, 0, 150, 120)).toBeCloseTo(-60, 9);
  });

  it('AC-1: is the strike angle at half the duration', () => {
    expect(swingAngleDeg(0, 75, 150, 120)).toBeCloseTo(0, 9);
    expect(swingAngleDeg(90, 75, 150, 120)).toBeCloseTo(90, 9);
  });

  it('AC-1: ends at strike angle + 60 at the full duration', () => {
    expect(swingAngleDeg(0, 150, 150, 120)).toBeCloseTo(60, 9);
  });

  it('AC-1: sweeps linearly (a quarter of the time is a quarter of the sweep)', () => {
    expect(swingAngleDeg(10, 37.5, 150, 120)).toBeCloseTo(10 - 60 + 30, 9);
  });

  it('AC-1: clamps before the start and after the end', () => {
    expect(swingAngleDeg(0, -40, 150, 120)).toBeCloseTo(-60, 9);
    expect(swingAngleDeg(0, 9999, 150, 120)).toBeCloseTo(60, 9);
  });

  it('AC-1: works for negative and large strike angles (no wrapping in the formula)', () => {
    expect(swingAngleDeg(-90, 0, 150, 120)).toBeCloseTo(-150, 9);
    expect(swingAngleDeg(180, 150, 150, 120)).toBeCloseTo(240, 9);
  });

  it('AC-1: a sweep of 0 stays on the strike angle', () => {
    expect(swingAngleDeg(33, 40, 150, 0)).toBeCloseTo(33, 9);
  });

  it('AC-1: never decreases as time grows', () => {
    let previous = -Infinity;
    for (let elapsed = -10; elapsed <= 200; elapsed += 5) {
      const angle = swingAngleDeg(20, elapsed, 150, 120);
      expect(angle).toBeGreaterThanOrEqual(previous);
      previous = angle;
    }
  });
});

describe('AC-1: fadeAlpha(elapsed, duration)', () => {
  it('AC-1: is 1 at the start, 0.5 at half, 0 at the end', () => {
    expect(fadeAlpha(0, 250)).toBeCloseTo(1, 9);
    expect(fadeAlpha(125, 250)).toBeCloseTo(0.5, 9);
    expect(fadeAlpha(250, 250)).toBeCloseTo(0, 9);
  });

  it('AC-1: falls linearly', () => {
    expect(fadeAlpha(50, 250)).toBeCloseTo(0.8, 9);
    expect(fadeAlpha(200, 250)).toBeCloseTo(0.2, 9);
  });

  it('AC-1: clamps to [0, 1] outside the window', () => {
    expect(fadeAlpha(-30, 250)).toBe(1);
    expect(fadeAlpha(1000, 250)).toBe(0);
  });
});

describe('AC-4: pulseScale(elapsed, period, min, max)', () => {
  const pulse = (elapsed: number): number => pulseScale(elapsed, 400, 0.9, 1.1);

  it('AC-4: starts at the midpoint 1.0', () => {
    expect(pulse(0)).toBeCloseTo(1, 9);
  });

  it('AC-4: peaks at max a quarter period in, is the midpoint at half, bottoms at min at three quarters', () => {
    expect(pulse(100)).toBeCloseTo(1.1, 9);
    expect(pulse(200)).toBeCloseTo(1.0, 9);
    expect(pulse(300)).toBeCloseTo(0.9, 9);
    expect(pulse(400)).toBeCloseTo(1.0, 9);
  });

  it('AC-4: repeats every period', () => {
    expect(pulse(130)).toBeCloseTo(pulse(530), 9);
    expect(pulse(130)).toBeCloseTo(pulse(930), 9);
  });

  it('AC-4: stays inside [min, max] for any time', () => {
    for (let elapsed = 0; elapsed <= 2000; elapsed += 7) {
      expect(pulse(elapsed)).toBeGreaterThanOrEqual(0.9 - 1e-9);
      expect(pulse(elapsed)).toBeLessThanOrEqual(1.1 + 1e-9);
    }
  });

  it('AC-4: uses the given range (midpoint and half-range from min and max)', () => {
    expect(pulseScale(0, 1000, 1, 3)).toBeCloseTo(2, 9);
    expect(pulseScale(250, 1000, 1, 3)).toBeCloseTo(3, 9);
    expect(pulseScale(750, 1000, 1, 3)).toBeCloseTo(1, 9);
  });
});

describe('AC-4: chopRisePx(elapsed, duration, startRise, endRise) (slice 42b2)', () => {
  const rise = (elapsed: number): number => chopRisePx(elapsed, 100, 40, 8);

  it('AC-4: starts at 40 px above the target', () => {
    expect(rise(0)).toBeCloseTo(40, 9);
  });

  it('AC-4: is 24 px halfway (50 of 100 ms)', () => {
    expect(rise(50)).toBeCloseTo(24, 9);
  });

  it('AC-4: ends at 8 px at 100 ms and stays there afterwards', () => {
    expect(rise(100)).toBeCloseTo(8, 9);
    expect(rise(9999)).toBeCloseTo(8, 9);
  });

  it('AC-4: stays at 40 for negative elapsed time', () => {
    expect(rise(-25)).toBeCloseTo(40, 9);
  });

  it('AC-4: falls linearly and never rises as time grows', () => {
    expect(rise(25)).toBeCloseTo(32, 9);
    let previous = Infinity;
    for (let elapsed = -10; elapsed <= 150; elapsed += 5) {
      expect(rise(elapsed)).toBeLessThanOrEqual(previous + 1e-9);
      previous = rise(elapsed);
    }
  });
});
