import { describe, expect, it } from 'vitest';
import {
  callOutAlpha,
  callOutDue,
  callOutRise,
  callOutText,
  castCircleAlpha,
  castCircleScale,
  isCallOutShown,
  isCastCircleShown,
  usesCastCircle,
  type CastLookTiming,
} from '../../../src/skills/rules/castLooks';
import { CAST_LOOK } from '../../../src/data/skills';

// Slice 18 (docs/slices/18-cast-circle-bench-close.md, section 2). Timings are passed in, shaped like CAST_LOOK.

const timing: CastLookTiming = CAST_LOOK;

describe('AC-1: casting circle formulas', () => {
  it('AC-1: CAST_LOOK holds the spec numbers', () => {
    expect(CAST_LOOK.circleDurationMs).toBe(200);
    expect(CAST_LOOK.circleStartScale).toBe(0.6);
    expect(CAST_LOOK.circleStartAlpha).toBe(0.8);
    expect(CAST_LOOK.circleDepth).toBe(0.85);
  });

  it('AC-1: scale goes 0.6 to 1.0 linearly over 200 ms', () => {
    expect(castCircleScale(0, timing)).toBeCloseTo(0.6, 9);
    expect(castCircleScale(100, timing)).toBeCloseTo(0.8, 9);
    expect(castCircleScale(200, timing)).toBeCloseTo(1, 9);
  });

  it('AC-1: scale is clamped before 0 and after the duration', () => {
    expect(castCircleScale(-50, timing)).toBeCloseTo(0.6, 9);
    expect(castCircleScale(5000, timing)).toBeCloseTo(1, 9);
  });

  it('AC-1: alpha goes 0.8 to 0 linearly over 200 ms and is clamped', () => {
    expect(castCircleAlpha(0, timing)).toBeCloseTo(0.8, 9);
    expect(castCircleAlpha(50, timing)).toBeCloseTo(0.6, 9);
    expect(castCircleAlpha(100, timing)).toBeCloseTo(0.4, 9);
    expect(castCircleAlpha(200, timing)).toBeCloseTo(0, 9);
    expect(castCircleAlpha(-10, timing)).toBeCloseTo(0.8, 9);
    expect(castCircleAlpha(9999, timing)).toBeCloseTo(0, 9);
  });

  it('AC-1: the circle is shown for 0 <= age < 200 only', () => {
    expect(isCastCircleShown(0, timing)).toBe(true);
    expect(isCastCircleShown(199.9, timing)).toBe(true);
    expect(isCastCircleShown(200, timing)).toBe(false);
    expect(isCastCircleShown(-1, timing)).toBe(false);
  });

  it('AC-1: a custom timing is honoured (no constants baked into the rule)', () => {
    const other: CastLookTiming = {
      ...CAST_LOOK,
      circleDurationMs: 100,
      circleStartScale: 0.5,
      circleStartAlpha: 1,
    };
    expect(castCircleScale(50, other)).toBeCloseTo(0.75, 9);
    expect(castCircleAlpha(50, other)).toBeCloseTo(0.5, 9);
    expect(isCastCircleShown(100, other)).toBe(false);
  });

  it('AC-1: only magic skills use the circle', () => {
    expect(usesCastCircle({ damageType: 'magic' } as never)).toBe(true);
    expect(usesCastCircle({ damageType: 'physical' } as never)).toBe(false);
    expect(usesCastCircle({ damageType: 'none' } as never)).toBe(false);
  });
});

describe('AC-2: call-out formulas', () => {
  it('AC-2: CAST_LOOK holds the spec numbers', () => {
    expect(CAST_LOOK.callOutDurationMs).toBe(900);
    expect(CAST_LOOK.callOutFadeStartMs).toBe(600);
    expect(CAST_LOOK.callOutRisePx).toBe(12);
    expect(CAST_LOOK.callOutGapPx).toBe(4);
    expect(CAST_LOOK.callOutDepth).toBe(6);
  });

  it('AC-2: rise goes 0 to 12 px linearly over 900 ms and is clamped', () => {
    expect(callOutRise(0, timing)).toBeCloseTo(0, 9);
    expect(callOutRise(450, timing)).toBeCloseTo(6, 9);
    expect(callOutRise(900, timing)).toBeCloseTo(12, 9);
    expect(callOutRise(-10, timing)).toBeCloseTo(0, 9);
    expect(callOutRise(4000, timing)).toBeCloseTo(12, 9);
  });

  it('AC-2: alpha is 1 until +600 ms, then falls linearly to 0 at +900 ms', () => {
    expect(callOutAlpha(0, timing)).toBeCloseTo(1, 9);
    expect(callOutAlpha(599, timing)).toBeCloseTo(1, 9);
    expect(callOutAlpha(600, timing)).toBeCloseTo(1, 9);
    expect(callOutAlpha(750, timing)).toBeCloseTo(0.5, 9);
    expect(callOutAlpha(900, timing)).toBeCloseTo(0, 9);
    expect(callOutAlpha(2000, timing)).toBeCloseTo(0, 9);
  });

  it('AC-2: the call-out is shown for 0 <= age < 900 only', () => {
    expect(isCallOutShown(0, timing)).toBe(true);
    expect(isCallOutShown(899.9, timing)).toBe(true);
    expect(isCallOutShown(900, timing)).toBe(false);
    expect(isCallOutShown(-1, timing)).toBe(false);
  });

  it('AC-2: the text is the skill name plus two exclamation marks', () => {
    expect(callOutText('Magnum Break')).toBe('Magnum Break!!');
    expect(callOutText('Provoke')).toBe('Provoke!!');
    expect(callOutText('Endure')).toBe('Endure!!');
  });
});

describe('AC-3: call-out pacing gate', () => {
  it('owner request 2026-12-11: no per-skill gate, only 100 ms between any two skill call-outs', () => {
    expect(CAST_LOOK.callOutMinGapMs).toBe(100);
  });

  it('AC-3: a skill never called before (NaN) is due at any time, including 0', () => {
    expect(callOutDue(Number.NaN, 0, 5000)).toBe(true);
    expect(callOutDue(Number.NaN, 123456, 5000)).toBe(true);
  });

  it('AC-3: due exactly at the gap, not before', () => {
    expect(callOutDue(0, 4999, 5000)).toBe(false);
    expect(callOutDue(0, 5000, 5000)).toBe(true);
    expect(callOutDue(0, 6000, 5000)).toBe(true);
  });

  it('owner request 2026-12-11: Magnum Break at a 2000 ms cooldown calls on every cast', () => {
    let last = Number.NaN;
    const called: number[] = [];
    for (let cast = 0; cast < 8; cast++) {
      const now = cast * 2000;
      if (callOutDue(last, now, CAST_LOOK.callOutMinGapMs)) {
        called.push(now);
        last = now;
      }
    }
    expect(called).toEqual([0, 2000, 4000, 6000, 8000, 10000, 12000, 14000]);
  });

  it('AC-3: a time of 0 as the last call is a real call, not "never"', () => {
    expect(callOutDue(0, 100, 5000)).toBe(false);
  });
});
