import { describe, expect, it } from 'vitest';
import { collectLandingBlastHits, landingBlastDamage } from '../../../src/skills/rules/launch';
import type { SplashCandidate } from '../../../src/skills/rules/strike';

// Slice 19f AC-5: the landing-blast rule. The spec names no pure function: these two names are the
// test-author's PROPOSAL (see "Needed interfaces" in the report). Radius 80 (centre distance),
// damage 0.6 x the cast's hit damage, the launched target itself is excluded.

const RADIUS = 80;

function walker(x: number, y: number, active = true): SplashCandidate {
  return { x, y, active, def: { radius: 14 } };
}

function hits(members: SplashCandidate[], excluded: number, x = 0, y = 0): number[] {
  const out = new Array<number>(members.length).fill(-1);
  const count = collectLandingBlastHits(x, y, RADIUS, excluded, members, out);
  return out.slice(0, count);
}

describe('AC-5: landing blast damage', () => {
  it('AC-5: 0.6 x 40 = 24 at base; modifiers and flat adds scale it', () => {
    expect(landingBlastDamage(40, 0.6)).toBeCloseTo(24, 6);
    expect(landingBlastDamage(60, 0.6)).toBeCloseTo(36, 6);
  });
});

describe('AC-5: collectLandingBlastHits', () => {
  it('AC-5: 50 px from the landing point is hit, 120 px is not', () => {
    expect(hits([walker(0, 0), walker(50, 0), walker(120, 0)], 0)).toEqual([1]);
  });

  it('AC-5: the radius is a centre distance, inclusive at 80 px, not widened by the enemy radius', () => {
    expect(hits([walker(80, 0), walker(81, 0)], -1)).toEqual([0]);
  });

  it('AC-5: the launched target itself is excluded even though it stands in the centre', () => {
    expect(hits([walker(0, 0), walker(10, 0)], 0)).toEqual([1]);
  });

  it('AC-5: inactive enemies are skipped', () => {
    expect(hits([walker(30, 0, false), walker(30, 0)], -1)).toEqual([1]);
  });

  it('AC-5: nobody around gives zero hits; the centre is where the blast is, not the origin', () => {
    expect(hits([walker(0, 0)], 0)).toEqual([]);
    expect(hits([walker(300, 10), walker(340, 10)], 0, 300, 0)).toEqual([1]);
  });
});
