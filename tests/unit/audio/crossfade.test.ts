import { describe, expect, it } from 'vitest';
import { fadeInGain, fadeOutGain, fadeProgress } from '../../../src/audio/rules/crossfade';

// Slice 12 AC-1: equal-power crossfade math.
describe('crossfade (slice 12)', () => {
  it('AC-1: fadeInGain is sin(p*pi/2) and fadeOutGain is cos(p*pi/2)', () => {
    for (const p of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]) {
      expect(fadeInGain(p)).toBeCloseTo(Math.sin((p * Math.PI) / 2), 12);
      expect(fadeOutGain(p)).toBeCloseTo(Math.cos((p * Math.PI) / 2), 12);
    }
  });

  it('AC-1: end points: in goes 0 to 1, out goes 1 to 0', () => {
    expect(fadeInGain(0)).toBe(0);
    expect(fadeInGain(1)).toBeCloseTo(1, 12);
    expect(fadeOutGain(0)).toBe(1);
    expect(fadeOutGain(1)).toBeCloseTo(0, 12);
  });

  it('AC-1: p is clamped to [0, 1]', () => {
    expect(fadeInGain(-0.5)).toBe(fadeInGain(0));
    expect(fadeInGain(7)).toBeCloseTo(1, 12);
    expect(fadeOutGain(-3)).toBe(1);
    expect(fadeOutGain(2)).toBeCloseTo(0, 12);
  });

  it('AC-1: fadeInGain^2 + fadeOutGain^2 = 1 for any p (within 1e-9)', () => {
    for (let i = 0; i <= 1000; i += 1) {
      const p = i / 1000;
      const sum = fadeInGain(p) ** 2 + fadeOutGain(p) ** 2;
      expect(Math.abs(sum - 1)).toBeLessThan(1e-9);
    }
    for (const p of [-10, -0.001, 1.001, 99]) {
      expect(Math.abs(fadeInGain(p) ** 2 + fadeOutGain(p) ** 2 - 1)).toBeLessThan(1e-9);
    }
  });

  it('AC-1: fadeProgress is elapsed / duration, clamped to [0, 1]', () => {
    expect(fadeProgress(0, 1500)).toBe(0);
    expect(fadeProgress(750, 1500)).toBe(0.5);
    expect(fadeProgress(1500, 1500)).toBe(1);
    expect(fadeProgress(9999, 1500)).toBe(1);
    expect(fadeProgress(-100, 1500)).toBe(0);
  });

  it('AC-1: fadeProgress with duration 0 returns 1', () => {
    expect(fadeProgress(0, 0)).toBe(1);
    expect(fadeProgress(500, 0)).toBe(1);
  });
});
