import { describe, expect, it } from 'vitest';
import { scaledApplication } from '../../../src/run/rules/statusScaling';
import type { StatusApplication } from '../../../src/enemies/rules/statusTypes';

// Slice 43b AC-3 / AC-4 (amendment 6): scaledApplication(source, target, isKnockback, usesDuration,
// pushScale, durationScale) writes the scaled copy into `target` and never touches `source`.

const source = (): StatusApplication => ({
  durationMs: 1000,
  strength: 40,
  sourceX: 12,
  sourceY: -7,
});
const blank = (): StatusApplication => ({ durationMs: 0, strength: 0, sourceX: 0, sourceY: 0 });

describe('AC-3: knockback strength scales by the push scale', () => {
  it('AC-3: a knockback of 40 px with push scale 1.2 becomes 48 and keeps the source point', () => {
    const target = blank();
    scaledApplication(source(), target, true, false, 1.2, 1);
    expect(target.strength).toBeCloseTo(48, 9);
    expect(target.sourceX).toBe(12);
    expect(target.sourceY).toBe(-7);
  });

  it('AC-3: a knockback is not scaled by the duration scale', () => {
    const target = blank();
    scaledApplication(source(), target, true, false, 1, 1.5);
    expect(target.strength).toBeCloseTo(40, 9);
  });

  it('AC-3: a non-knockback status keeps its strength whatever the push scale', () => {
    const target = blank();
    scaledApplication({ ...source(), strength: 0.15 }, target, false, true, 1.2, 1);
    expect(target.strength).toBeCloseTo(0.15, 9);
  });
});

describe('AC-4: durations scale by the duration scale when the status uses one', () => {
  it('AC-4: 1000 ms with duration scale 1.2 becomes 1200', () => {
    const target = blank();
    scaledApplication(source(), target, false, true, 1, 1.2);
    expect(target.durationMs).toBeCloseTo(1200, 9);
  });

  it('AC-4: a status that does not use a duration keeps it unscaled', () => {
    const target = blank();
    scaledApplication(source(), target, true, false, 1, 1.2);
    expect(target.durationMs).toBe(1000);
  });

  it('AC-4: scales of 1 (neutral stats) copy the application exactly', () => {
    const target = blank();
    scaledApplication(source(), target, true, true, 1, 1);
    expect(target).toEqual(source());
  });
});

describe('AC-3 / AC-4: no mutation of the source', () => {
  it('the source object is left unchanged (slice 42 bug class: callers own their scratch)', () => {
    const original = source();
    scaledApplication(original, blank(), true, true, 1.2, 1.2);
    expect(original).toEqual(source());
  });

  it('the target is reused: a second call overwrites every field', () => {
    const target = blank();
    scaledApplication(source(), target, true, true, 2, 2);
    scaledApplication(
      { durationMs: 10, strength: 1, sourceX: 1, sourceY: 2 },
      target,
      false,
      false,
      5,
      5,
    );
    expect(target).toEqual({ durationMs: 10, strength: 1, sourceX: 1, sourceY: 2 });
  });
});
