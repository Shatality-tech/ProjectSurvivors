import { describe, expect, it } from 'vitest';
import { FRAME_MS, createRunClock } from '../../../src/run/rules/runClock';

describe('run clock', () => {
  it('AC-1: starts at zero frames and zero elapsed', () => {
    const c = createRunClock();
    expect(c.frames).toBe(0);
    expect(c.elapsedMs).toBe(0);
  });

  it('AC-1: 60 calls of 1000/60 ms give 60 frames', () => {
    const c = createRunClock();
    for (let i = 0; i < 60; i++) c.advance(1000 / 60);
    expect(c.frames).toBe(60);
    expect(c.elapsedMs).toBe(1000);
  });

  it('AC-1: 144 calls of 1000/144 ms give 60 frames', () => {
    const c = createRunClock();
    for (let i = 0; i < 144; i++) c.advance(1000 / 144);
    expect(c.frames).toBe(60);
  });

  it('AC-1: one call of 1000 ms gives 60 frames and returns frames ticked', () => {
    const c = createRunClock();
    expect(c.advance(1000)).toBe(60);
    expect(c.frames).toBe(60);
    expect(c.elapsedMs).toBe(1000);
  });

  it('AC-1: elapsedMs is Math.round(frames * 1000 / 60)', () => {
    const c = createRunClock();
    c.advance(FRAME_MS);
    expect(c.frames).toBe(1);
    expect(c.elapsedMs).toBe(17);
    c.advance(FRAME_MS);
    expect(c.frames).toBe(2);
    expect(c.elapsedMs).toBe(33);
    for (let i = 0; i < 100; i++) {
      c.advance(FRAME_MS);
      expect(c.elapsedMs).toBe(Math.round((c.frames * 1000) / 60));
    }
  });

  it('AC-1: frames is always an integer', () => {
    const c = createRunClock();
    for (const d of [3.3, 7.7, 16, 25.1, 0.4]) c.advance(d);
    expect(Number.isInteger(c.frames)).toBe(true);
  });

  it('AC-1: a zero delta ticks nothing; a sub-frame delta accumulates', () => {
    const c = createRunClock();
    expect(c.advance(0)).toBe(0);
    expect(c.advance(FRAME_MS / 2)).toBe(0);
    expect(c.frames).toBe(0);
    expect(c.advance(FRAME_MS / 2)).toBe(1);
    expect(c.frames).toBe(1);
  });

  it('AC-1: negative or non-finite delta throws RangeError', () => {
    const c = createRunClock();
    for (const bad of [-1, -0.001, NaN, Infinity, -Infinity]) {
      expect(() => c.advance(bad)).toThrow(RangeError);
    }
    expect(c.frames).toBe(0);
  });

  it('AC-1: clocks are independent', () => {
    const a = createRunClock();
    const b = createRunClock();
    a.advance(1000);
    expect(b.frames).toBe(0);
  });
});
