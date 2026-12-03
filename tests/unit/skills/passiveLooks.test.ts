import { describe, expect, it } from 'vitest';
import {
  dynamoRingScale,
  relaxGlowAlpha,
  spearLookTint,
  swordLookTint,
  type HitLookFlags,
} from '../../../src/skills/rules/passiveLooks';

// Slice 42d AC-3 (pulse formulas) and AC-4 (tint rules).

const NONE: HitLookFlags = { auraBlade: false, enchantBlade: false };
const AURA: HitLookFlags = { auraBlade: true, enchantBlade: false };
const ENCHANT: HitLookFlags = { auraBlade: false, enchantBlade: true };
const BOTH: HitLookFlags = { auraBlade: true, enchantBlade: true };
const NORMAL = 0xffcc66;

describe('swordLookTint', () => {
  it('AC-4: without Aura Blade the normal tint is kept', () => {
    expect(swordLookTint(NORMAL, NONE)).toBe(NORMAL);
    expect(swordLookTint(NORMAL, ENCHANT)).toBe(NORMAL);
  });
  it('AC-4: with Aura Blade it is pale blue 0x9fd8ff, with or without Enchant Blade', () => {
    expect(swordLookTint(NORMAL, AURA)).toBe(0x9fd8ff);
    expect(swordLookTint(NORMAL, BOTH)).toBe(0x9fd8ff);
  });
});

describe('spearLookTint', () => {
  it('AC-4: without Enchant Blade the normal tint is kept', () => {
    expect(spearLookTint(NORMAL, NONE)).toBe(NORMAL);
    expect(spearLookTint(NORMAL, AURA)).toBe(NORMAL);
  });
  it('AC-4: with Enchant Blade it is violet 0xb48cff, with or without Aura Blade', () => {
    expect(spearLookTint(NORMAL, ENCHANT)).toBe(0xb48cff);
    expect(spearLookTint(NORMAL, BOTH)).toBe(0xb48cff);
  });
  it('AC-4: the tint functions are pure (the flags object is not changed)', () => {
    const flags = { ...BOTH };
    swordLookTint(NORMAL, flags);
    spearLookTint(NORMAL, flags);
    expect(flags).toEqual(BOTH);
  });
});

describe('dynamoRingScale', () => {
  const PERIOD = 1200;
  const samples = Array.from({ length: 121 }, (_, index) => index * 10);

  it('AC-3: stays within [min, max] over two periods', () => {
    for (const now of [...samples, ...samples.map((ms) => ms + 5000)]) {
      const scale = dynamoRingScale(now, PERIOD, 0.9, 1.0);
      expect(scale).toBeGreaterThanOrEqual(0.9 - 1e-9);
      expect(scale).toBeLessThanOrEqual(1.0 + 1e-9);
    }
  });
  it('AC-3: reaches both ends of the range within one period', () => {
    const values = samples.map((ms) => dynamoRingScale(ms, PERIOD, 0.9, 1.0));
    expect(Math.min(...values)).toBeCloseTo(0.9, 2);
    expect(Math.max(...values)).toBeCloseTo(1.0, 2);
  });
  it('AC-3: repeats every period', () => {
    for (const now of [0, 130, 700, 1111]) {
      expect(dynamoRingScale(now + PERIOD, PERIOD, 0.9, 1.0)).toBeCloseTo(
        dynamoRingScale(now, PERIOD, 0.9, 1.0),
        6,
      );
    }
  });
  it('AC-3: a different range and period are honoured (parameters, not constants)', () => {
    const values = Array.from({ length: 200 }, (_, index) =>
      dynamoRingScale(index * 10, 2000, 2, 4),
    );
    expect(Math.min(...values)).toBeCloseTo(2, 2);
    expect(Math.max(...values)).toBeCloseTo(4, 2);
  });
  it('AC-3: min = max gives a constant', () => {
    expect(dynamoRingScale(123, 1200, 1, 1)).toBeCloseTo(1, 9);
  });
});

describe('relaxGlowAlpha', () => {
  const PERIOD = 800;
  const samples = Array.from({ length: 81 }, (_, index) => index * 10);

  it('AC-3: stays within [0, maxAlpha]', () => {
    for (const now of [...samples, ...samples.map((ms) => ms + 9000)]) {
      const alpha = relaxGlowAlpha(now, PERIOD, 0.4);
      expect(alpha).toBeGreaterThanOrEqual(-1e-9);
      expect(alpha).toBeLessThanOrEqual(0.4 + 1e-9);
    }
  });
  it('AC-3: actually pulses: reaches maxAlpha and dips lower within one period', () => {
    const values = samples.map((ms) => relaxGlowAlpha(ms, PERIOD, 0.4));
    expect(Math.max(...values)).toBeCloseTo(0.4, 2);
    expect(Math.min(...values)).toBeLessThan(0.3);
  });
  it('AC-3: repeats every period', () => {
    for (const now of [0, 90, 399, 777]) {
      expect(relaxGlowAlpha(now + PERIOD, PERIOD, 0.4)).toBeCloseTo(
        relaxGlowAlpha(now, PERIOD, 0.4),
        6,
      );
    }
  });
  it('AC-3: maxAlpha 0 gives 0', () => {
    expect(relaxGlowAlpha(250, PERIOD, 0)).toBeCloseTo(0, 9);
  });
});
