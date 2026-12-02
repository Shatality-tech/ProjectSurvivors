import { describe, expect, it } from 'vitest';
import { pickDensestAim } from '../../../src/skills/rules/cone';
import type { SplashCandidate } from '../../../src/skills/rules/strike';

// Slice 19f AC-3: Dragon Breath's aim rule. Of the enemies whose centre is within range, the one
// whose direction gives the cone with the most enemies; ties: the nearer candidate, then the lower
// member index. Cone: range 180, half angle 30 (60 degrees).

const RANGE = 180;
const HALF_ANGLE = 30;

function walker(x: number, y: number, active = true, radius = 14): SplashCandidate {
  return { x, y, active, def: { radius } };
}

/** Runs the rule from the origin; returns the written unit aim or null when it reports no candidate. */
function aim(members: SplashCandidate[]): { x: number; y: number } | null {
  const out = { x: 99, y: 99 };
  const buffer = new Array<number>(Math.max(members.length, 1)).fill(-1);
  const found = pickDensestAim(0, 0, RANGE, HALF_ANGLE, members, buffer, out);
  return found ? out : null;
}

describe('AC-3: pickDensestAim', () => {
  it('AC-3: the spec setup: 3 at 120 px left and 1 at 100 px right: the aim points left', () => {
    const result = aim([walker(-120, -10), walker(-120, 0), walker(-120, 10), walker(100, 0)]);
    expect(result).not.toBeNull();
    expect(result!.x).toBeLessThan(-0.99);
    expect(Math.abs(result!.y)).toBeLessThan(0.1);
  });

  it('AC-3: the written aim is a unit vector', () => {
    const result = aim([walker(-120, -10), walker(0, 150)])!;
    expect(Math.hypot(result.x, result.y)).toBeCloseTo(1, 6);
  });

  it('AC-3: no candidate in range gives false and leaves `out` untouched', () => {
    const out = { x: 99, y: 99 };
    const found = pickDensestAim(0, 0, RANGE, HALF_ANGLE, [walker(200, 0)], [-1], out);
    expect(found).toBe(false);
    expect(out).toEqual({ x: 99, y: 99 });
    expect(aim([])).toBeNull();
  });

  it('AC-3: only a centre within range is a candidate: 200 px away is not, 180 px is', () => {
    expect(aim([walker(200, 0)])).toBeNull();
    expect(aim([walker(180, 0)])).not.toBeNull();
  });

  it('AC-3: inactive members are ignored', () => {
    expect(aim([walker(50, 0, false)])).toBeNull();
    const result = aim([walker(-50, 0, false), walker(-50, 1, false), walker(60, 0)])!;
    expect(result.x).toBeGreaterThan(0.99);
  });

  it('AC-3: a single enemy is aimed at directly (any direction)', () => {
    const result = aim([walker(0, 100)])!;
    expect(result.x).toBeCloseTo(0, 6);
    expect(result.y).toBeCloseTo(1, 6);
  });

  it('AC-3: a tie in count goes to the nearer candidate', () => {
    // One enemy right at 150 px, one left at 60 px: each cone holds just itself.
    const result = aim([walker(150, 0), walker(-60, 0)])!;
    expect(result.x).toBeCloseTo(-1, 6);
  });

  it('AC-3: a tie in count and distance goes to the lower member index', () => {
    const first = aim([walker(100, 0), walker(-100, 0)])!;
    expect(first.x).toBeCloseTo(1, 6);
    const swapped = aim([walker(-100, 0), walker(100, 0)])!;
    expect(swapped.x).toBeCloseTo(-1, 6);
  });

  it('AC-3: the cone from the aimed candidate counts enemies inside it, not only those on the line', () => {
    // The up pair sits within a few degrees of each other; the lone walker to the right covers 1.
    const result = aim([walker(100, 0), walker(0, -100), walker(25, -100)])!;
    expect(result.y).toBeLessThan(-0.9);
  });

  it('AC-3: the call is repeatable with the same answer (the buffer is only scratch)', () => {
    const members = [walker(-120, -10), walker(-120, 0), walker(100, 0)];
    expect(aim(members)).toEqual(aim(members));
  });

  it('AC-3 (review): a candidate is reached like collectInCone does, range + its radius: radius 40 at range + 20 counts', () => {
    expect(aim([walker(RANGE + 20, 0, true, 40)])).not.toBeNull();
    // Just past range + radius it is still out.
    expect(aim([walker(RANGE + 41, 0, true, 40)])).toBeNull();
  });

  it('AC-3 (review): a large enemy centred past the range is counted in the cone it stands in', () => {
    // Left pair inside range; a big enemy at range + 20 further left (radius 40) joins the left cone.
    const members = [
      walker(-100, 0),
      walker(RANGE + 20, 30, true, 40),
      walker(RANGE + 20, -30, true, 40),
      walker(-100, 80),
    ];
    const result = aim(members)!;
    expect(result.x).toBeGreaterThan(0.8);
  });
});
