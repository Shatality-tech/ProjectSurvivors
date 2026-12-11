import { describe, expect, it } from 'vitest';
import {
  ChargeState,
  cancelCharge,
  startChargeClock,
  stepCharge,
  type ChargeTuning,
} from '../../../src/enemies/rules/chargeBehaviour';

// Slice 44 (docs/slices/44-charger-behaviour.md): the pure charge cycle. Numbers are the spec's
// (design-numbers section 2); `stepCharge` is only called while the motion mode is `chase`.

const tuning: ChargeTuning = {
  rangePx: 200,
  minRangePx: 60,
  windupMs: 600,
  dashSpeed: 360,
  dashMs: 500,
  cooldownMs: 4000,
  firstDelayMs: 1500,
};

/** (dx, dy) = player minus enemy; 100 px to the right is comfortably inside the 60..200 band. */
const IN_RANGE = { dx: 100, dy: 0 };

const step = (state: ChargeState, nowMs: number, dx = IN_RANGE.dx, dy = IN_RANGE.dy) =>
  stepCharge(state, nowMs, dx, dy, tuning);

/** A state that has just entered wind-up at `nowMs` (first step at 0 starts the delay clock). */
function windingUpAt(startMs = 1500): ChargeState {
  const state = new ChargeState();
  step(state, 0, 1000, 0); // out of range: starts the first-charge delay at 0
  expect(step(state, startMs)).toBe('windup');
  return state;
}

/** A state that has just entered the dash (wind-up began at 1500, dash at 2100). */
function dashingAt2100(): ChargeState {
  const state = windingUpAt(1500);
  expect(step(state, 2100)).toBe('dash');
  return state;
}

describe('AC-4: ChargeState.reset', () => {
  it('AC-4: a fresh state is in chase with the first-charge delay not started', () => {
    const state = new ChargeState();
    expect(state.phase).toBe('chase');
    expect(state.readyAtMs).toBe(-1);
  });

  it('AC-4: reset() returns a dashing state to chase with the delay not started', () => {
    const state = dashingAt2100();
    expect(state.phase).toBe('dash');
    state.reset();
    expect(state.phase).toBe('chase');
    expect(state.readyAtMs).toBe(-1);
  });

  it('AC-4: reset() from wind-up and from a post-dash cooldown also restarts the 1500 ms delay', () => {
    const winding = windingUpAt();
    winding.reset();
    expect(winding.phase).toBe('chase');
    expect(winding.readyAtMs).toBe(-1);

    const cooling = dashingAt2100();
    expect(step(cooling, 2600)).toBe('end');
    cooling.reset();
    expect(cooling.readyAtMs).toBe(-1);
    // The delay restarts from the next step's clock, not from the old cooldown.
    expect(step(cooling, 50_000)).toBe('none');
    expect(step(cooling, 51_499)).toBe('none');
    expect(step(cooling, 51_500)).toBe('windup');
  });

  it('AC-4: a reset enemy waits firstDelayMs from its first step (no clock needed at spawn)', () => {
    const state = new ChargeState();
    state.reset();
    expect(step(state, 7000)).toBe('none'); // first step sets readyAt = 7000 + 1500
    expect(state.phase).toBe('chase');
    expect(step(state, 8499)).toBe('none');
    expect(step(state, 8500)).toBe('windup');
  });
});

describe('AC-1: charge cycle', () => {
  it('AC-1: a charger is not ready before firstDelayMs, even in range', () => {
    const state = new ChargeState();
    expect(step(state, 0)).toBe('none');
    expect(step(state, 1499)).toBe('none');
    expect(state.phase).toBe('chase');
  });

  it('AC-1: at 1500 ms in range it enters wind-up and locks the normalised direction', () => {
    const state = new ChargeState();
    step(state, 0);
    expect(step(state, 1500, 0, 150)).toBe('windup');
    expect(state.phase).toBe('windup');
    expect(state.dirX).toBeCloseTo(0, 9);
    expect(state.dirY).toBeCloseTo(1, 9);
    expect(state.phaseEndMs).toBe(2100);
  });

  it('AC-1: the locked direction is normalised for a diagonal (3-4-5 triangle)', () => {
    const state = new ChargeState();
    step(state, 0);
    step(state, 1500, -90, 120); // 150 px away
    expect(state.dirX).toBeCloseTo(-0.6, 9);
    expect(state.dirY).toBeCloseTo(0.8, 9);
  });

  it('AC-1: the direction does not change when the player moves during wind-up', () => {
    const state = windingUpAt();
    const { dirX, dirY } = state;
    expect(step(state, 1700, 0, -150)).toBe('none');
    expect(step(state, 2000, -150, 0)).toBe('none');
    expect([state.dirX, state.dirY]).toEqual([dirX, dirY]);
  });

  it('AC-1: wind-up lasts 600 ms, then the dash starts (phaseEndMs scheduled, not now)', () => {
    const state = windingUpAt(1500);
    expect(step(state, 2099)).toBe('none');
    expect(state.phase).toBe('windup');
    expect(step(state, 2100)).toBe('dash');
    expect(state.phase).toBe('dash');
    expect(state.phaseEndMs).toBe(2600);
  });

  it('AC-1: a long frame does not drift the dash end (scheduled from the wind-up end)', () => {
    const state = windingUpAt(1500);
    expect(step(state, 2150)).toBe('dash'); // 50 ms late
    expect(state.phaseEndMs).toBe(2600);
  });

  it('AC-1: the dash lasts 500 ms, ends in chase with readyAt = dash end + 4000', () => {
    const state = dashingAt2100();
    expect(step(state, 2599)).toBe('none');
    expect(state.phase).toBe('dash');
    expect(step(state, 2600)).toBe('end');
    expect(state.phase).toBe('chase');
    expect(state.readyAtMs).toBe(6600);
  });

  it('AC-1: cooldown is measured from the scheduled dash end even if the end frame is late', () => {
    const state = dashingAt2100();
    expect(step(state, 2640)).toBe('end');
    expect(state.readyAtMs).toBe(6600);
  });

  it('AC-1: no new wind-up before 4000 ms after the dash end, then one starts', () => {
    const state = dashingAt2100();
    step(state, 2600);
    expect(step(state, 6599)).toBe('none');
    expect(state.phase).toBe('chase');
    expect(step(state, 6600)).toBe('windup');
  });

  it('AC-1: only one transition per call (a huge time jump still goes wind-up -> dash only)', () => {
    const state = windingUpAt(1500);
    expect(step(state, 100_000)).toBe('dash');
    expect(state.phase).toBe('dash');
    expect(step(state, 100_001)).toBe('end');
    expect(state.phase).toBe('chase');
  });

  it('AC-1: dash and wind-up do not need the player in range any more (the dash is committed)', () => {
    const state = windingUpAt();
    expect(step(state, 2100, 5000, 5000)).toBe('dash');
    expect(step(state, 2600, 5000, 5000)).toBe('end');
  });
});

describe('AC-1: range band (60..200 px)', () => {
  const readyState = (): ChargeState => {
    const state = new ChargeState();
    step(state, 0, 1000, 0);
    return state;
  };

  it('AC-1: out of range (beyond 200 px) stays in chase while ready; it starts once in range', () => {
    const state = readyState();
    expect(step(state, 2000, 200.5, 0)).toBe('none');
    expect(step(state, 2017, 150, 0)).toBe('windup');
  });

  it('AC-1: exactly 200 px starts a wind-up (range is inclusive)', () => {
    const state = readyState();
    expect(step(state, 1500, 200, 0)).toBe('windup');
  });

  it('AC-1: exactly 60 px starts a wind-up (min range is inclusive)', () => {
    const state = readyState();
    expect(step(state, 1500, 0, -60)).toBe('windup');
  });

  it('AC-1: closer than 60 px stays in chase, including 0 px (no NaN direction)', () => {
    const state = readyState();
    expect(step(state, 1500, 59.9, 0)).toBe('none');
    expect(step(state, 1600, 0, 0)).toBe('none');
    expect(step(state, 1700, 20, 20)).toBe('none');
    expect(state.phase).toBe('chase');
    expect(Number.isNaN(state.dirX)).toBe(false);
    expect(Number.isNaN(state.dirY)).toBe(false);
  });

  it('AC-1: a ready charger inside 60 px winds up as soon as it is back in the band', () => {
    const state = readyState();
    expect(step(state, 3000, 30, 0)).toBe('none');
    expect(step(state, 3017, 61, 0)).toBe('windup');
  });

  it('AC-1: the range test uses the squared distance on both axes (diagonal 141 px is in)', () => {
    const state = readyState();
    expect(step(state, 1500, 100, 100)).toBe('windup');
  });
});

describe('AC-2: cancelCharge (statuses win)', () => {
  it('AC-2: cancel during wind-up returns to chase, cooldown 4000 ms from the cancel', () => {
    const state = windingUpAt(1500);
    expect(cancelCharge(state, 1800, tuning)).toBe('cancel');
    expect(state.phase).toBe('chase');
    expect(state.readyAtMs).toBe(5800);
  });

  it('AC-2: cancel during the dash returns to chase, cooldown 4000 ms from the cancel', () => {
    const state = dashingAt2100();
    expect(cancelCharge(state, 2300, tuning)).toBe('cancel');
    expect(state.phase).toBe('chase');
    expect(state.readyAtMs).toBe(6300);
  });

  it('AC-2: after a cancel no wind-up starts before the cooldown ends, then one does', () => {
    const state = windingUpAt(1500);
    cancelCharge(state, 1800, tuning);
    expect(step(state, 2000)).toBe('none');
    expect(step(state, 5799)).toBe('none');
    expect(step(state, 5800)).toBe('windup');
  });

  it('AC-2: a cancelled wind-up never reaches the dash', () => {
    const state = windingUpAt(1500);
    cancelCharge(state, 1600, tuning);
    expect(step(state, 2100)).toBe('none');
    expect(step(state, 2700)).toBe('none');
    expect(state.phase).toBe('chase');
  });

  it('AC-2: cancel in chase does nothing and leaves readyAt unchanged', () => {
    const state = new ChargeState();
    step(state, 0, 1000, 0); // readyAt = 1500
    expect(cancelCharge(state, 900, tuning)).toBe('none');
    expect(state.readyAtMs).toBe(1500);
    expect(state.phase).toBe('chase');
  });

  it('AC-2: cancel on a not-started state (held from spawn) leaves readyAt at -1', () => {
    const state = new ChargeState();
    expect(cancelCharge(state, 500, tuning)).toBe('none');
    expect(state.readyAtMs).toBe(-1);
    // The delay then starts at the first chase step, as for a fresh spawn.
    expect(step(state, 9000, 1000, 0)).toBe('none');
    expect(state.readyAtMs).toBe(10_500);
  });

  it('AC-2: cancelling twice in a row counts once (the second is none)', () => {
    const state = windingUpAt();
    expect(cancelCharge(state, 1600, tuning)).toBe('cancel');
    expect(cancelCharge(state, 1700, tuning)).toBe('none');
    expect(state.readyAtMs).toBe(5600);
  });

  it('AC-2: each motion mode (pushed, held, wander) cancels the same way in wind-up and in dash', () => {
    // EnemyMotion maps every non-chase mode to cancelCharge before the status velocity.
    for (const mode of ['pushed', 'held', 'wander']) {
      const winding = windingUpAt(1500);
      expect(cancelCharge(winding, 1700, tuning), `${mode} in wind-up`).toBe('cancel');
      expect(winding.phase).toBe('chase');

      const dashing = dashingAt2100();
      expect(cancelCharge(dashing, 2400, tuning), `${mode} in dash`).toBe('cancel');
      expect(dashing.phase).toBe('chase');
      expect(dashing.readyAtMs).toBe(6400);
    }
  });
});

describe('AC-4: startChargeClock (delay counts from spawn, even while held)', () => {
  it('AC-4: startChargeClock starts the clock on a not-started state', () => {
    const state = new ChargeState();
    startChargeClock(state, 700, tuning);
    expect(state.readyAtMs).toBe(2200);
    expect(state.phase).toBe('chase');
  });

  it('AC-4: startChargeClock does not move the clock once started', () => {
    const state = new ChargeState();
    startChargeClock(state, 0, tuning);
    startChargeClock(state, 900, tuning);
    expect(state.readyAtMs).toBe(1500);
    cancelCharge(state, 1000, tuning); // chase: unchanged
    startChargeClock(state, 1100, tuning);
    expect(state.readyAtMs).toBe(1500);
  });

  it('AC-4: a charger held from spawn (clock started at 0) can wind up at the first chase step after 1500 ms', () => {
    const state = new ChargeState();
    for (let nowMs = 0; nowMs <= 2000; nowMs += 100) startChargeClock(state, nowMs, tuning);
    expect(stepCharge(state, 2000, 100, 0, tuning)).toBe('windup');
  });

  it('AC-4: after reset() the clock can start again', () => {
    const state = new ChargeState();
    startChargeClock(state, 0, tuning);
    state.reset();
    startChargeClock(state, 5000, tuning);
    expect(state.readyAtMs).toBe(6500);
  });
});

// Slice 17 (docs/slices/17-payon-forest.md) AC-3: the same cycle with the Wolf leap tuning.
describe('AC-3: the Wolf leap tuning (40..160 px, 400 ms wind-up, 450 px/s x 300 ms, 3000 ms cooldown, first after 1000 ms)', () => {
  const wolf: ChargeTuning = {
    rangePx: 160,
    minRangePx: 40,
    windupMs: 400,
    dashSpeed: 450,
    dashMs: 300,
    cooldownMs: 3000,
    firstDelayMs: 1000,
  };
  const wolfStep = (state: ChargeState, nowMs: number, dx = 100, dy = 0) =>
    stepCharge(state, nowMs, dx, dy, wolf);

  it('AC-3: not ready before 1000 ms, wind-up at 1000 ms in range lasting 400 ms', () => {
    const state = new ChargeState();
    expect(wolfStep(state, 0)).toBe('none');
    expect(wolfStep(state, 999)).toBe('none');
    expect(wolfStep(state, 1000)).toBe('windup');
    expect(state.phaseEndMs).toBe(1400);
    expect(wolfStep(state, 1399)).toBe('none');
    expect(wolfStep(state, 1400)).toBe('dash');
  });

  it('AC-3: the dash lasts 300 ms, then chase, and the next wind-up waits 3000 ms from the dash end', () => {
    const state = new ChargeState();
    wolfStep(state, 0);
    wolfStep(state, 1000);
    wolfStep(state, 1400);
    expect(state.phaseEndMs).toBe(1700);
    expect(wolfStep(state, 1699)).toBe('none');
    expect(wolfStep(state, 1700)).toBe('end');
    expect(state.phase).toBe('chase');
    expect(wolfStep(state, 4699)).toBe('none');
    expect(wolfStep(state, 4700)).toBe('windup');
  });

  it('AC-3: the range band is 40..160 px', () => {
    const outside = (dx: number) => {
      const state = new ChargeState();
      wolfStep(state, 0, 1000, 0);
      return wolfStep(state, 1000, dx, 0);
    };
    expect(outside(161)).toBe('none');
    expect(outside(160)).toBe('windup');
    expect(outside(40)).toBe('windup');
    expect(outside(39)).toBe('none');
  });

  it('AC-3: a stun cancel restarts a 3000 ms cooldown', () => {
    const state = new ChargeState();
    wolfStep(state, 0);
    wolfStep(state, 1000);
    cancelCharge(state, 1200, wolf);
    expect(state.phase).toBe('chase');
    expect(wolfStep(state, 4199)).toBe('none');
    expect(wolfStep(state, 4200)).toBe('windup');
  });
});
