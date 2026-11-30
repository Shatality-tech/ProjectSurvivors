import { describe, expect, it } from 'vitest';
import { FRAME_MS } from '../../../src/run/rules/runClock';
import { createSpawnAccumulator } from '../../../src/enemies/rules/spawnAccumulator';

describe('spawn accumulator', () => {
  it('AC-1: 60 frames at 1.0/s give 1 spawn in total', () => {
    const acc = createSpawnAccumulator();
    let total = 0;
    for (let i = 0; i < 60; i++) total += acc.advance(FRAME_MS, 1.0);
    expect(total).toBe(1);
  });

  it('AC-1: 1.0/s: the spawn is due on frame 60, not before', () => {
    const acc = createSpawnAccumulator();
    let total = 0;
    for (let i = 0; i < 59; i++) total += acc.advance(FRAME_MS, 1.0);
    expect(total).toBe(0);
    expect(acc.advance(FRAME_MS, 1.0)).toBe(1);
  });

  it('AC-1: 120 frames at 1.5/s give 3 spawns, the first at frame 40', () => {
    const acc = createSpawnAccumulator();
    const dueFrames: number[] = [];
    for (let frame = 1; frame <= 120; frame++) {
      const due = acc.advance(FRAME_MS, 1.5);
      for (let k = 0; k < due; k++) dueFrames.push(frame);
    }
    expect(dueFrames).toHaveLength(3);
    expect(dueFrames[0]).toBe(40);
  });

  it('AC-1: 30 frames at 1.0/s then 30 frames at 3.0/s give 2 spawns (0.5 + 1.5)', () => {
    const acc = createSpawnAccumulator();
    let total = 0;
    for (let i = 0; i < 30; i++) total += acc.advance(FRAME_MS, 1.0);
    expect(total).toBe(0);
    for (let i = 0; i < 30; i++) total += acc.advance(FRAME_MS, 3.0);
    expect(total).toBe(2);
  });

  it('AC-1: a large delta can make several spawns due at once', () => {
    const acc = createSpawnAccumulator();
    expect(acc.advance(3000, 1.0)).toBe(3);
  });

  it('AC-1: zero delta or zero rate gives nothing and keeps the credit', () => {
    const acc = createSpawnAccumulator();
    expect(acc.advance(0, 5)).toBe(0);
    expect(acc.advance(FRAME_MS, 0)).toBe(0);
    // 500 ms at 1/s twice: the half credits add up.
    expect(acc.advance(500, 1)).toBe(0);
    expect(acc.advance(500, 1)).toBe(1);
  });

  it('AC-1: negative or non-finite delta, or negative rate, throws RangeError', () => {
    const acc = createSpawnAccumulator();
    for (const bad of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => acc.advance(bad, 1)).toThrow(RangeError);
      expect(() => acc.advance(FRAME_MS, bad)).toThrow(RangeError);
    }
  });

  it('AC-1: a rejected call does not change the credit', () => {
    const acc = createSpawnAccumulator();
    acc.advance(500, 1);
    expect(() => acc.advance(-1, 1)).toThrow(RangeError);
    expect(acc.advance(500, 1)).toBe(1);
  });

  it('AC-1: accumulators are independent', () => {
    const first = createSpawnAccumulator();
    const second = createSpawnAccumulator();
    first.advance(500, 1);
    expect(second.advance(500, 1)).toBe(0);
  });
});
