import { describe, expect, it } from 'vitest';
import { createSpawnTimer } from '../../src/logic/spawnTimer';

const FRAME = 1000 / 60;

function totalSpawnsAfterFrames(frames: number): number {
  const timer = createSpawnTimer(1000);
  let total = 0;
  for (let i = 0; i < frames; i++) total += timer.advance(FRAME);
  return total;
}

describe('spawn timer', () => {
  it('AC-1: 16 frames of 1000/60 ms give 0 spawns due', () => {
    expect(totalSpawnsAfterFrames(16)).toBe(0);
  });

  it('AC-1: 59 frames give 0 and 60 frames give 1 (float tolerance)', () => {
    expect(totalSpawnsAfterFrames(59)).toBe(0);
    expect(totalSpawnsAfterFrames(60)).toBe(1);
  });

  it('AC-1: 300 frames give 5 spawns in total', () => {
    expect(totalSpawnsAfterFrames(300)).toBe(5);
  });

  it('AC-1: a single advance(5000) gives 5', () => {
    expect(createSpawnTimer(1000).advance(5000)).toBe(5);
  });

  it('AC-1: advance(0) gives 0; remainder carries over between calls', () => {
    const timer = createSpawnTimer(1000);
    expect(timer.advance(0)).toBe(0);
    expect(timer.advance(600)).toBe(0);
    expect(timer.advance(600)).toBe(1);
    expect(timer.advance(800)).toBe(1);
  });

  it('AC-1: negative or non-finite delta throws RangeError', () => {
    const timer = createSpawnTimer(1000);
    for (const bad of [-1, NaN, Infinity, -Infinity]) {
      expect(() => timer.advance(bad)).toThrow(RangeError);
    }
  });

  it('AC-1: invalid interval throws RangeError', () => {
    for (const bad of [0, -5, NaN, Infinity]) {
      expect(() => createSpawnTimer(bad)).toThrow(RangeError);
    }
  });
});
