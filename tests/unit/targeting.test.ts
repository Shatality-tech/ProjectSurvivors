import { describe, expect, it } from 'vitest';
import { aimVelocity, findNearestInRange, type TargetCandidate } from '../../src/logic/targeting';

const point = (x: number, y: number, active = true): TargetCandidate => ({ x, y, active });

describe('findNearestInRange', () => {
  it('AC-1: returns the index of the closest point within range', () => {
    expect(findNearestInRange(0, 0, [point(300, 0), point(100, 0), point(200, 0)], 400)).toBe(1);
  });
  it('AC-1: measures from the given origin, not from (0, 0)', () => {
    expect(findNearestInRange(100, 100, [point(0, 0), point(110, 100)], 400)).toBe(1);
  });
  it('AC-1: ties go to the lowest index', () => {
    expect(findNearestInRange(0, 0, [point(50, 0), point(0, 50), point(-50, 0)], 400)).toBe(0);
  });
  it('AC-1: none within range returns -1', () => {
    expect(findNearestInRange(0, 0, [point(401, 0), point(0, -500)], 400)).toBe(-1);
  });
  it('AC-1: a point at exactly range counts as in range', () => {
    expect(findNearestInRange(0, 0, [point(400, 0)], 400)).toBe(0);
    expect(findNearestInRange(0, 0, [point(300, 400)], 500)).toBe(0);
  });
  it('AC-1: inactive points are skipped, even when closer', () => {
    expect(findNearestInRange(0, 0, [point(10, 0, false), point(200, 0)], 400)).toBe(1);
    expect(findNearestInRange(0, 0, [point(10, 0, false)], 400)).toBe(-1);
  });
  it('AC-1: empty list returns -1', () => {
    expect(findNearestInRange(0, 0, [], 400)).toBe(-1);
  });
  it('AC-1: a point on the origin is found', () => {
    expect(findNearestInRange(5, 5, [point(5, 5)], 400)).toBe(0);
  });
});

describe('findNearestInRange with an exclusion list', () => {
  // Distances from the origin: index 0 = 400 (out of range for 300), 1 = 100, 2 = 200, 3 = 300, 4 = 250.
  const candidates = [point(400, 0), point(100, 0), point(200, 0), point(300, 0), point(250, 0)];

  it('AC-2: excluding the nearest returns the 2nd nearest', () => {
    expect(findNearestInRange(0, 0, candidates, 300, [1], 1)).toBe(2);
  });
  it('AC-2: excluding the nearest and 2nd nearest returns the 3rd nearest, in order', () => {
    expect(findNearestInRange(0, 0, candidates, 300, [1, 2], 2)).toBe(4);
    expect(findNearestInRange(0, 0, candidates, 300, [1, 2, 4], 3)).toBe(3);
  });
  it('AC-2: all in-range targets excluded returns -1', () => {
    expect(findNearestInRange(0, 0, candidates, 300, [1, 2, 3, 4], 4)).toBe(-1);
  });
  it('AC-2: only the first excludedCount entries count; stale entries beyond it are ignored', () => {
    expect(findNearestInRange(0, 0, candidates, 300, [1, 2, 4], 1)).toBe(2);
    expect(findNearestInRange(0, 0, candidates, 300, [1, 2], 0)).toBe(1);
  });
  it('AC-2: an exclusion list with count 0 behaves like no list', () => {
    expect(findNearestInRange(0, 0, candidates, 300, [], 0)).toBe(1);
    expect(findNearestInRange(0, 0, candidates, 300)).toBe(1);
  });
  it('AC-2: excluding an index that is not a candidate in range changes nothing', () => {
    expect(findNearestInRange(0, 0, candidates, 300, [0], 1)).toBe(1);
  });
});

describe('aimVelocity', () => {
  it('AC-1: (0,0) to (3,4) at speed 10 gives (6, 8) and returns out', () => {
    const out = { x: 0, y: 0 };
    const result = aimVelocity(0, 0, 3, 4, 10, out);
    expect(result).toBe(out);
    expect(out.x).toBeCloseTo(6);
    expect(out.y).toBeCloseTo(8);
  });
  it('AC-1: same point fires along +x at full speed', () => {
    const out = { x: 99, y: 99 };
    aimVelocity(7, 7, 7, 7, 10, out);
    expect(out.x).toBeCloseTo(10);
    expect(out.y).toBeCloseTo(0);
  });
  it('AC-1: direction is relative to the start point and the length is the speed', () => {
    const out = { x: 0, y: 0 };
    aimVelocity(100, 100, 100, 50, 400, out);
    expect(out.x).toBeCloseTo(0);
    expect(out.y).toBeCloseTo(-400);
  });
});
