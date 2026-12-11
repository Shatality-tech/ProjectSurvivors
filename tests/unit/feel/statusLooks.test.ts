import { describe, expect, it } from 'vitest';
import {
  headIconFor,
  NO_STATUS_TINT,
  sleepBobOffset,
  statusTintFor,
  stunStarFrame,
  type StatusQuery,
  type StatusTintColors,
} from '../../../src/feel/rules/statusLooks';
import type { StatusId } from '../../../src/enemies/rules/statusTypes';

// Slice 15 (docs/slices/15-status-looks.md): pure look rules. AC-2 (tints), AC-3 (overlays).

/** A fake StatusQuery: exactly the listed statuses are active. */
function having(...active: StatusId[]): StatusQuery {
  const set = new Set<StatusId>(active);
  return { isActive: (status: StatusId) => set.has(status), isBroken: () => false };
}

const COLORS: StatusTintColors = {
  freeze: 0x111111,
  poison: 0x222222,
  burn: 0x333333,
  blind: 0x444444,
};
const TINT_PRIORITY = ['freeze', 'poison', 'burn', 'blind'] as const;

describe('statusTintFor', () => {
  it('AC-2: each tint status alone gives its own colour', () => {
    for (const status of TINT_PRIORITY) {
      expect(statusTintFor(having(status), 0, COLORS), status).toBe(COLORS[status]);
    }
  });

  it('AC-2: for every pair the higher priority wins (freeze > poison > burn > blind)', () => {
    for (let high = 0; high < TINT_PRIORITY.length; high++) {
      for (let low = high + 1; low < TINT_PRIORITY.length; low++) {
        const winner = TINT_PRIORITY[high]!;
        const loser = TINT_PRIORITY[low]!;
        expect(statusTintFor(having(loser, winner), 0, COLORS), `${winner} over ${loser}`).toBe(
          COLORS[winner],
        );
      }
    }
  });

  it('AC-2: all four at once gives the freeze colour', () => {
    expect(statusTintFor(having('blind', 'burn', 'poison', 'freeze'), 0, COLORS)).toBe(
      COLORS.freeze,
    );
  });

  it('AC-2: nothing active gives NO_STATUS_TINT', () => {
    expect(statusTintFor(having(), 0, COLORS)).toBe(NO_STATUS_TINT);
  });

  it('AC-2: only statuses without a tint give NO_STATUS_TINT', () => {
    const noTint: StatusId[] = [
      'slow',
      'weakened',
      'knockback',
      'stun',
      'sleep',
      'root',
      'vulnerable',
    ];
    expect(statusTintFor(having(...noTint), 0, COLORS)).toBe(NO_STATUS_TINT);
  });

  it('AC-2: NO_STATUS_TINT can never be a real colour (it is negative)', () => {
    expect(NO_STATUS_TINT).toBeLessThan(0);
  });

  it('AC-2: the query receives the current time', () => {
    const seen: number[] = [];
    const query: StatusQuery = {
      isActive: (_status: StatusId, nowMs: number) => {
        seen.push(nowMs);
        return false;
      },
      isBroken: () => false,
    };
    statusTintFor(query, 1234, COLORS);
    expect(seen.length).toBeGreaterThan(0);
    for (const nowMs of seen) expect(nowMs).toBe(1234);
  });
});

describe('headIconFor', () => {
  it('AC-3: each head status alone gives its icon', () => {
    expect(headIconFor(having('stun'), 0)).toBe('stunStars');
    expect(headIconFor(having('sleep'), 0)).toBe('sleepZ');
    expect(headIconFor(having('vulnerable'), 0)).toBe('provokeMark');
  });

  it('AC-3: priority is stun > sleep > vulnerable', () => {
    expect(headIconFor(having('stun', 'sleep', 'vulnerable'), 0)).toBe('stunStars');
    expect(headIconFor(having('stun', 'sleep'), 0)).toBe('stunStars');
    expect(headIconFor(having('stun', 'vulnerable'), 0)).toBe('stunStars');
    expect(headIconFor(having('sleep', 'vulnerable'), 0)).toBe('sleepZ');
  });

  it('AC-3: nothing, or statuses with no head icon, give null', () => {
    expect(headIconFor(having(), 0)).toBeNull();
    expect(headIconFor(having('freeze', 'root', 'poison', 'burn', 'blind', 'slow'), 0)).toBeNull();
  });
});

describe('stunStarFrame (nowMs, 100, 4)', () => {
  const frame = (nowMs: number) => stunStarFrame(nowMs, 100, 4);
  it('AC-3: frame 0 at 0, 1 at 100, 3 at 399, back to 0 at 400', () => {
    expect(frame(0)).toBe(0);
    expect(frame(99)).toBe(0);
    expect(frame(100)).toBe(1);
    expect(frame(399)).toBe(3);
    expect(frame(400)).toBe(0);
  });
  it('AC-3: the cycle repeats and stays inside 0..3', () => {
    expect(frame(10_000)).toBe(0);
    expect(frame(10_250)).toBe(2);
    for (let nowMs = 0; nowMs < 2000; nowMs += 7) {
      expect(frame(nowMs)).toBeGreaterThanOrEqual(0);
      expect(frame(nowMs)).toBeLessThanOrEqual(3);
    }
  });
});

describe('sleepBobOffset (nowMs, 1000, 2)', () => {
  const bob = (nowMs: number) => sleepBobOffset(nowMs, 1000, 2);
  it('AC-3: 0 at 0, +2 at 250, about 0 at 500, -2 at 750, period 1000', () => {
    expect(bob(0)).toBeCloseTo(0, 6);
    expect(bob(250)).toBeCloseTo(2, 6);
    expect(bob(500)).toBeCloseTo(0, 6);
    expect(bob(750)).toBeCloseTo(-2, 6);
    expect(bob(1000)).toBeCloseTo(0, 6);
    expect(bob(1250)).toBeCloseTo(2, 6);
  });
  it('AC-3: never leaves 2 px either way', () => {
    for (let nowMs = 0; nowMs < 3000; nowMs += 13) {
      expect(Math.abs(bob(nowMs))).toBeLessThanOrEqual(2 + 1e-9);
    }
  });
});
