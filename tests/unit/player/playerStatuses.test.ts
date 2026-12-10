import { describe, expect, it } from 'vitest';
import { PLAYER_STATUS_IDS, PlayerStatuses } from '../../../src/player/rules/PlayerStatuses';

// Slice 16b (docs/slices/16b-player-statuses-fire-wall.md) AC-1: the pure player status rules.
// The tuning is copied from the spec so these tests do not depend on data/.

const TUNING = { stunMaxMs: 500, stunImmunityMs: 1500, burnTickMs: 500 };

const make = () => new PlayerStatuses(TUNING);

/** Takes every burn tick due at `nowMs` and returns their damages. */
function drainBurn(statuses: PlayerStatuses, nowMs: number): number[] {
  const ticks: number[] = [];
  for (let guard = 0; guard < 100; guard++) {
    const tick = statuses.takeDueBurnTick(nowMs);
    if (tick <= 0) break;
    ticks.push(tick);
  }
  return ticks;
}

describe('AC-1: ids', () => {
  it('AC-1: the fixed id order is slow, stun, burn, curse', () => {
    expect([...PLAYER_STATUS_IDS]).toEqual(['slow', 'stun', 'burn', 'curse']);
  });
});

describe('AC-1: apply, expire, reapply (slow, burn, curse)', () => {
  it.each(['slow', 'burn', 'curse'] as const)(
    'AC-1: %s is active from the apply until its end',
    (id) => {
      const statuses = make();
      expect(statuses.isActive(id, 0)).toBe(false);
      expect(statuses.apply(id, 2000, 0.4, 100)).toBe('applied');
      expect(statuses.isActive(id, 100)).toBe(true);
      expect(statuses.isActive(id, 2099)).toBe(true);
      expect(statuses.isActive(id, 2100)).toBe(false); // now < end
      expect(statuses.endMs(id)).toBe(2100);
      expect(statuses.strength(id)).toBeCloseTo(0.4, 9);
    },
  );

  it.each(['slow', 'burn', 'curse'] as const)(
    'AC-1: reapplying %s ends at the later end time',
    (id) => {
      const statuses = make();
      statuses.apply(id, 3000, 0.4, 0);
      statuses.apply(id, 1000, 0.4, 500); // would end at 1500: shorter, ignored
      expect(statuses.endMs(id)).toBe(3000);
      statuses.apply(id, 3000, 0.4, 1000); // ends at 4000: later wins
      expect(statuses.endMs(id)).toBe(4000);
    },
  );

  it.each(['slow', 'burn', 'curse'] as const)(
    'AC-1: reapplying %s keeps the larger strength',
    (id) => {
      const statuses = make();
      statuses.apply(id, 3000, 0.5, 0);
      statuses.apply(id, 3000, 0.2, 100);
      expect(statuses.strength(id)).toBeCloseTo(0.5, 9);
      statuses.apply(id, 3000, 0.8, 200);
      expect(statuses.strength(id)).toBeCloseTo(0.8, 9);
    },
  );

  it.each(['slow', 'burn', 'curse'] as const)(
    'AC-1: a fresh %s after expiry replaces the strength',
    (id) => {
      const statuses = make();
      statuses.apply(id, 1000, 0.8, 0);
      expect(statuses.isActive(id, 1000)).toBe(false);
      statuses.apply(id, 1000, 0.2, 5000);
      expect(statuses.strength(id)).toBeCloseTo(0.2, 9);
      expect(statuses.endMs(id)).toBe(6000);
    },
  );

  it('AC-1: statuses are independent of each other', () => {
    const statuses = make();
    statuses.apply('slow', 1000, 0.4, 0);
    expect(statuses.isActive('curse', 10)).toBe(false);
    expect(statuses.isActive('burn', 10)).toBe(false);
    expect(statuses.isStunned(10)).toBe(false);
  });
});

describe('AC-1: stun', () => {
  it('AC-1: a stun is capped at 500 ms', () => {
    const statuses = make();
    expect(statuses.apply('stun', 2000, 1, 1000)).toBe('applied');
    expect(statuses.endMs('stun')).toBe(1500);
    expect(statuses.isStunned(1499)).toBe(true);
    expect(statuses.isStunned(1500)).toBe(false);
  });

  it('AC-1: a stun shorter than the cap keeps its own length', () => {
    const statuses = make();
    statuses.apply('stun', 200, 1, 0);
    expect(statuses.endMs('stun')).toBe(200);
  });

  it('AC-1: a stun applied while stunned is ignored and the end is unchanged', () => {
    const statuses = make();
    statuses.apply('stun', 500, 1, 0);
    expect(statuses.apply('stun', 500, 1, 300)).toBe('immune');
    expect(statuses.endMs('stun')).toBe(500);
    expect(statuses.apply('stun', 100, 1, 499)).toBe('immune');
    expect(statuses.endMs('stun')).toBe(500);
  });

  it('AC-1: after a stun ends the player is immune to stun for 1500 ms', () => {
    const statuses = make();
    statuses.apply('stun', 500, 1, 0); // ends at 500, immune until 2000
    expect(statuses.stunImmuneUntilMs).toBe(2000);
    expect(statuses.apply('stun', 500, 1, 500)).toBe('immune'); // the instant it ended
    expect(statuses.apply('stun', 500, 1, 1999)).toBe('immune');
    expect(statuses.isStunned(1999)).toBe(false);
  });

  it('AC-1: a stun applied at exactly the end of the immunity works (1 000 ms after the end is still immune, 1 600 ms after works)', () => {
    const statuses = make();
    statuses.apply('stun', 500, 1, 0);
    expect(statuses.apply('stun', 500, 1, 1500)).toBe('immune'); // 1000 ms after the end
    expect(statuses.apply('stun', 500, 1, 2000)).toBe('applied'); // exactly 1500 ms after the end
    expect(statuses.endMs('stun')).toBe(2500);
  });

  it('AC-1: a second stun after the immunity sets a new immunity window', () => {
    const statuses = make();
    statuses.apply('stun', 500, 1, 0);
    statuses.apply('stun', 500, 1, 2100); // ends 2600, immune until 4100
    expect(statuses.stunImmuneUntilMs).toBe(4100);
    expect(statuses.apply('stun', 500, 1, 4000)).toBe('immune');
    expect(statuses.apply('stun', 500, 1, 4100)).toBe('applied');
  });

  it('AC-1: an ignored stun does not move the immunity window', () => {
    const statuses = make();
    statuses.apply('stun', 500, 1, 0);
    statuses.apply('stun', 500, 1, 1000); // ignored
    expect(statuses.stunImmuneUntilMs).toBe(2000);
  });

  it('AC-1: a capped stun sets its immunity from the capped end, not the asked end', () => {
    const statuses = make();
    statuses.apply('stun', 5000, 1, 0);
    expect(statuses.stunImmuneUntilMs).toBe(500 + 1500);
  });
});

describe('AC-1: burn tick schedule', () => {
  it('AC-1: the first tick is 500 ms after applying, then one every 500 ms (6 ticks for 3000 ms)', () => {
    const statuses = make();
    statuses.apply('burn', 3000, 4, 1000);
    expect(drainBurn(statuses, 1000)).toEqual([]);
    expect(drainBurn(statuses, 1499)).toEqual([]);
    expect(drainBurn(statuses, 1500)).toEqual([4]);
    expect(drainBurn(statuses, 1999)).toEqual([]);
    expect(drainBurn(statuses, 2000)).toEqual([4]);
    expect(drainBurn(statuses, 4000)).toEqual([4, 4, 4, 4]); // 2500, 3000, 3500, 4000: the tick at the end fires
    expect(drainBurn(statuses, 9000)).toEqual([]);
  });

  it('AC-1: stepping once past the end delivers all 6 ticks and no more', () => {
    const statuses = make();
    statuses.apply('burn', 3000, 4, 0);
    expect(drainBurn(statuses, 10000)).toEqual([4, 4, 4, 4, 4, 4]);
  });

  it('AC-1: a long frame delivers every due tick when the caller loops', () => {
    const statuses = make();
    statuses.apply('burn', 3000, 4, 0);
    expect(drainBurn(statuses, 1600)).toEqual([4, 4, 4]); // 500, 1000, 1500
  });

  it('AC-1: a reapply keeps the tick schedule and extends the end', () => {
    const statuses = make();
    statuses.apply('burn', 3000, 4, 0);
    expect(drainBurn(statuses, 1200)).toEqual([4, 4]); // 500, 1000
    statuses.apply('burn', 3000, 4, 1200); // ends 4200; schedule stays at 1500, 2000 ...
    expect(drainBurn(statuses, 1499)).toEqual([]);
    expect(drainBurn(statuses, 1500)).toEqual([4]);
    expect(drainBurn(statuses, 99999)).toHaveLength(5); // 2000 .. 4000 (the 1500 tick was taken)
  });

  it('AC-1: a reapply with a larger strength raises the tick damage', () => {
    const statuses = make();
    statuses.apply('burn', 3000, 4, 0);
    statuses.apply('burn', 3000, 10, 100);
    expect(drainBurn(statuses, 500)).toEqual([10]);
  });

  it('AC-1: a fresh burn after expiry starts a new schedule 500 ms after the apply', () => {
    const statuses = make();
    statuses.apply('burn', 1000, 4, 0);
    expect(drainBurn(statuses, 5000)).toEqual([4, 4]);
    statuses.apply('burn', 1000, 6, 6000);
    expect(drainBurn(statuses, 6499)).toEqual([]);
    expect(drainBurn(statuses, 6500)).toEqual([6]);
  });

  it('AC-1: no burn, no ticks', () => {
    expect(make().takeDueBurnTick(100000)).toBe(0);
  });
});

describe('AC-1: speedFactor and damageDealtFactor', () => {
  it('AC-1: speedFactor is 1 - slow strength while slowed, else 1', () => {
    const statuses = make();
    expect(statuses.speedFactor(0)).toBe(1);
    statuses.apply('slow', 2000, 0.4, 0);
    expect(statuses.speedFactor(1999)).toBeCloseTo(0.6, 9);
    expect(statuses.speedFactor(2000)).toBe(1);
  });

  it('AC-1: speedFactor at the strongest slow 0.9 is 0.1', () => {
    const statuses = make();
    statuses.apply('slow', 1000, 0.9, 0);
    expect(statuses.speedFactor(10)).toBeCloseTo(0.1, 9);
  });

  it('AC-1: damageDealtFactor is 1 - curse strength while cursed, else 1', () => {
    const statuses = make();
    expect(statuses.damageDealtFactor(0)).toBe(1);
    statuses.apply('curse', 4000, 0.3, 0);
    expect(statuses.damageDealtFactor(3999)).toBeCloseTo(0.7, 9);
    expect(statuses.damageDealtFactor(4000)).toBe(1);
  });

  it('AC-1: stun, burn and slow do not change damageDealtFactor; curse and burn do not change speedFactor', () => {
    const statuses = make();
    statuses.apply('stun', 500, 1, 0);
    statuses.apply('burn', 3000, 4, 0);
    statuses.apply('curse', 3000, 0.3, 0);
    expect(statuses.speedFactor(10)).toBe(1);
    const other = make();
    other.apply('slow', 3000, 0.4, 0);
    other.apply('stun', 500, 1, 0);
    other.apply('burn', 3000, 4, 0);
    expect(other.damageDealtFactor(10)).toBe(1);
  });
});

describe('AC-1: clear', () => {
  it('AC-1: clear ends every status, the stun immunity and the burn schedule', () => {
    const statuses = make();
    statuses.apply('slow', 5000, 0.4, 0);
    statuses.apply('stun', 500, 1, 0);
    statuses.apply('burn', 5000, 4, 0);
    statuses.apply('curse', 5000, 0.3, 0);
    statuses.clear();
    for (const id of PLAYER_STATUS_IDS) expect(statuses.isActive(id, 10), id).toBe(false);
    expect(statuses.isStunned(10)).toBe(false);
    expect(statuses.speedFactor(10)).toBe(1);
    expect(statuses.damageDealtFactor(10)).toBe(1);
    expect(statuses.takeDueBurnTick(5000)).toBe(0);
    expect(statuses.apply('stun', 500, 1, 20)).toBe('applied'); // immunity cleared too
  });

  it('AC-1: a burn applied after clear starts a fresh schedule', () => {
    const statuses = make();
    statuses.apply('burn', 3000, 4, 0);
    statuses.clear();
    statuses.apply('burn', 3000, 4, 100);
    expect(drainBurn(statuses, 599)).toEqual([]);
    expect(drainBurn(statuses, 600)).toEqual([4]);
  });
});
