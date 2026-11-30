import { describe, expect, it } from 'vitest';
import {
  damageNumberAlpha,
  damageNumberOffset,
  formatDamage,
  isEffectActive,
} from '../../../src/feel/rules/feel';
import { FEEL } from '../../../src/data/feel';
import { findOldestActive } from '../../../src/shared/pooling';

describe('formatDamage', () => {
  it('AC-1: whole numbers stay as they are', () => {
    expect(formatDamage(10)).toBe('10');
  });
  it('AC-1: float noise is rounded away (Might L1 on 10)', () => {
    expect(formatDamage(11.000000000000002)).toBe('11');
  });
  it('AC-1: .5 rounds up', () => {
    expect(formatDamage(19.5)).toBe('20');
  });
  it('AC-1: anything below 1 shows at least 1', () => {
    expect(formatDamage(0.3)).toBe('1');
    expect(formatDamage(0)).toBe('1');
    expect(formatDamage(0.5)).toBe('1');
  });
  it('AC-1: large values are plain integers', () => {
    expect(formatDamage(12345.4)).toBe('12345');
  });
});

describe('damageNumberOffset (age, 600, 30)', () => {
  const offset = (age: number) => damageNumberOffset(age, 600, 30);
  it('AC-1: starts at 0 and rises linearly to -30', () => {
    expect(offset(0)).toBeCloseTo(0, 10);
    expect(offset(300)).toBeCloseTo(-15, 10);
    expect(offset(150)).toBeCloseTo(-7.5, 10);
    expect(offset(600)).toBeCloseTo(-30, 10);
  });
  it('AC-1: clamped at -30 after the lifetime', () => {
    expect(offset(601)).toBeCloseTo(-30, 10);
    expect(offset(100000)).toBeCloseTo(-30, 10);
  });
  it('AC-1: negative age gives 0 (never below the start)', () => {
    expect(Math.abs(offset(-50))).toBe(0);
  });
});

describe('damageNumberAlpha (age, 300, 600)', () => {
  const alpha = (age: number) => damageNumberAlpha(age, 300, 600);
  it('AC-1: fully opaque until the fade start', () => {
    expect(alpha(0)).toBe(1);
    expect(alpha(299)).toBe(1);
    expect(alpha(300)).toBe(1);
  });
  it('AC-1: fades linearly to 0 at the lifetime', () => {
    expect(alpha(450)).toBeCloseTo(0.5, 10);
    expect(alpha(375)).toBeCloseTo(0.75, 10);
    expect(alpha(600)).toBeCloseTo(0, 10);
  });
  it('AC-1: 0 after the lifetime', () => {
    expect(alpha(601)).toBe(0);
    expect(alpha(5000)).toBe(0);
  });
});

describe('isEffectActive', () => {
  it('AC-1: true for start <= now < start + duration', () => {
    expect(isEffectActive(100, 80, 100)).toBe(true);
    expect(isEffectActive(100, 80, 150)).toBe(true);
    expect(isEffectActive(100, 80, 179.9)).toBe(true);
  });
  it('AC-1: false at start + duration and later', () => {
    expect(isEffectActive(100, 80, 180)).toBe(false);
    expect(isEffectActive(100, 80, 1000)).toBe(false);
  });
  it('AC-1: false before the start', () => {
    expect(isEffectActive(100, 80, 99.9)).toBe(false);
  });
  it('AC-1: a zero duration is never active', () => {
    expect(isEffectActive(100, 0, 100)).toBe(false);
  });
});

describe('damage number pool choice', () => {
  const slot = (active: boolean, spawnOrder: number) => ({ active, spawnOrder });
  it('AC-1: when every slot is busy the oldest (lowest spawnOrder) is reused', () => {
    const busy = [slot(true, 12), slot(true, 3), slot(true, 40)];
    expect(findOldestActive(busy)).toBe(1);
  });
});

describe('FEEL data', () => {
  it('AC-3: every number is finite and > 0', () => {
    for (const [key, value] of Object.entries(FEEL)) {
      expect(Number.isFinite(value), key).toBe(true);
      expect(value, key).toBeGreaterThan(0);
    }
  });
  it('AC-3: fade starts before the lifetime ends', () => {
    expect(FEEL.damageNumberFadeStartMs).toBeLessThan(FEEL.damageNumberLifetimeMs);
  });
  it('AC-3: the damage number pool has 60 slots', () => {
    expect(FEEL.damageNumberPoolSize).toBe(60);
  });
  it('AC-2: flash lasts 80 ms in white', () => {
    expect(FEEL.flashMs).toBe(80);
    expect(FEEL.flashColor).toBe(0xffffff);
  });
  it('AC-3: numbers rise 30 px over 600 ms, boss hits are yellow', () => {
    expect(FEEL.damageNumberRisePx).toBe(30);
    expect(FEEL.damageNumberLifetimeMs).toBe(600);
    expect(FEEL.damageNumberBossColor).toBe(0xffd84a);
  });
  it('AC-4: hurt shake lasts 200 ms at 0.006', () => {
    expect(FEEL.hurtShakeMs).toBe(200);
    expect(FEEL.hurtShakeIntensity).toBe(0.006);
  });
});
