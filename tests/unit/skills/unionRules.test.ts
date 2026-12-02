import { describe, expect, it } from 'vitest';
import { nextPulseAtMs } from '../../../src/skills/rules/buffPulse';
import { blockBurstDue, innerBurstDamage } from '../../../src/skills/rules/novaBurst';
import { isReflectWindowOpen } from '../../../src/skills/rules/proc';

// Slice 19e: the pure rules named in the Implementation plan (sections 4, 5 and 6). File names of
// buffPulse.ts and novaBurst.ts are the test-author's proposal (see "Needed interfaces").

describe('AC-2: Frenzy pulse timing (pulse k due at start + k x everyMs while < activeUntil)', () => {
  const START = 1000;
  const EVERY = 2000;
  const UNTIL = START + 6000;

  it('AC-2: pulse 0 is due at the start, pulse 1 at +2000, pulse 2 at +4000', () => {
    expect(nextPulseAtMs(START, 0, EVERY, UNTIL)).toBe(1000);
    expect(nextPulseAtMs(START, 1, EVERY, UNTIL)).toBe(3000);
    expect(nextPulseAtMs(START, 2, EVERY, UNTIL)).toBe(5000);
  });

  it('AC-2: pulse 3 would land exactly on the end (+6000), which is not inside the window: none', () => {
    expect(nextPulseAtMs(START, 3, EVERY, UNTIL)).toBe(Infinity);
    expect(nextPulseAtMs(START, 4, EVERY, UNTIL)).toBe(Infinity);
  });

  it('AC-2: a pulse index past the end is never due, even for a short window', () => {
    expect(nextPulseAtMs(0, 1, 2000, 1500)).toBe(Infinity);
    expect(nextPulseAtMs(0, 0, 2000, 1500)).toBe(0);
  });

  it('AC-2: a window of zero length has no pulse at all', () => {
    expect(nextPulseAtMs(500, 0, 2000, 500)).toBe(Infinity);
  });
});

describe('AC-3: inner burst damage (inner radius takes the multiplier, edge inclusive)', () => {
  const INNER = { radiusPx: 60, damageMultiplier: 2 };

  it('AC-3: 40 px is inside: 36 x 2 = 72', () => {
    expect(innerBurstDamage(36, 40, INNER)).toBe(72);
  });

  it('AC-3: 120 px is outside the inner radius: 36', () => {
    expect(innerBurstDamage(36, 120, INNER)).toBe(36);
  });

  it('AC-3: exactly 60 px counts as inside, 60.01 px does not', () => {
    expect(innerBurstDamage(36, 60, INNER)).toBe(72);
    expect(innerBurstDamage(36, 60.01, INNER)).toBe(36);
  });

  it('AC-3: distance 0 (a walker on the player) is inside', () => {
    expect(innerBurstDamage(36, 0, INNER)).toBe(72);
  });

  it('AC-3: no inner burst (null) leaves the damage alone at any distance', () => {
    expect(innerBurstDamage(12, 0, null)).toBe(12);
    expect(innerBurstDamage(12, 50, null)).toBe(12);
  });

  it('AC-3: the multiplier scales the damage it is given (boosted 43.2 -> 86.4 inside)', () => {
    expect(innerBurstDamage(43.2, 10, INNER)).toBeCloseTo(86.4, 9);
  });
});

describe('AC-3: block burst gap rule (at most one per minGapMs)', () => {
  it('AC-3: the first block burst is always due (no previous burst: NaN)', () => {
    expect(blockBurstDue(Number.NaN, 0, 500)).toBe(true);
    expect(blockBurstDue(Number.NaN, 123456, 500)).toBe(true);
  });

  it('AC-3: two blocks 200 ms apart fire one', () => {
    expect(blockBurstDue(1000, 1200, 500)).toBe(false);
  });

  it('AC-3: two blocks 600 ms apart fire two', () => {
    expect(blockBurstDue(1000, 1600, 500)).toBe(true);
  });

  it('AC-3: exactly the gap (500 ms) is due, one ms less is not', () => {
    expect(blockBurstDue(1000, 1500, 500)).toBe(true);
    expect(blockBurstDue(1000, 1499, 500)).toBe(false);
  });

  it('AC-3: simulating blocks at 0, 200, 600 and 700 ms fires at 0 and 600 only', () => {
    let last = Number.NaN;
    const fired: number[] = [];
    for (const at of [0, 200, 600, 700]) {
      if (blockBurstDue(last, at, 500)) {
        fired.push(at);
        last = at;
      }
    }
    expect(fired).toEqual([0, 600]);
  });
});

describe('AC-4: isReflectWindowOpen(startMs, nowMs, periodMs, openMs)', () => {
  const open = (now: number) => isReflectWindowOpen(500, now, 10000, 3000);

  it('AC-4: open at the start, open until 3000 ms later (exclusive)', () => {
    expect(open(500)).toBe(true);
    expect(open(3499)).toBe(true);
    expect(open(3500)).toBe(false);
  });

  it('AC-4: closed between 3000 and 10000 ms, reopens 10000 ms after the first opening', () => {
    expect(open(9000)).toBe(false);
    expect(open(10499)).toBe(false);
    expect(open(10500)).toBe(true);
    expect(open(13499)).toBe(true);
    expect(open(13500)).toBe(false);
  });

  it('AC-4: keeps repeating every period (third opening at +20000)', () => {
    expect(open(20500)).toBe(true);
    expect(open(23500)).toBe(false);
  });

  it('AC-4: an open time equal to the period is always open', () => {
    expect(isReflectWindowOpen(0, 7777, 1000, 1000)).toBe(true);
  });
});
