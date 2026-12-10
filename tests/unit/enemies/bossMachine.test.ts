import { describe, expect, it } from 'vitest';
import {
  BossBrain,
  bossDamageTakenFactor,
  bossSpeedFactor,
  cancelSkill,
  isArmoured,
  isDashing,
  resetBrain,
  shellActive,
  stepBoss,
} from '../../../src/enemies/rules/bossMachine';
import { isFullyOnScreen, rushHits, summonPoint } from '../../../src/enemies/rules/bossGeometry';
import type { BossDef, BossInput, BossSkillDef } from '../../../src/enemies/rules/bossTypes';

// Slice 16 (docs/slices/16-boss-engine-golden-thief-bug.md) AC-1, AC-3 and AC-5 rules: the pure
// boss state machine. The defs below are inline fixtures with the spec's numbers; the machine is
// driven in 1 ms steps so phase boundaries land on exact milliseconds.

type Event = ReturnType<typeof stepBoss>;

const BOSS_RADIUS = 40;
const VIEW = { widthPx: 960, heightPx: 540 };

const POWER_UP = {
  id: 'powerUp',
  kind: 'self',
  effect: 'powerUp',
  telegraphMs: 500,
  recoverMs: 0,
  cooldownMs: 0,
  firstUseMs: 0,
  minPhase: 2,
  once: true,
  damaging: false,
  walksDuringTelegraph: true,
  durationMs: 0,
  speedFactor: 1.25,
} as unknown as BossSkillDef;

const GOLDEN_SHELL = {
  id: 'goldenShell',
  kind: 'self',
  effect: 'shell',
  telegraphMs: 500,
  recoverMs: 0,
  cooldownMs: 15000,
  firstUseMs: 8000,
  minPhase: 1,
  once: false,
  damaging: false,
  walksDuringTelegraph: true,
  durationMs: 3000,
  magicDamageFactor: 0.25,
} as unknown as BossSkillDef;

const SUMMON_BROOD = {
  id: 'summonBrood',
  kind: 'summon',
  enemyId: 'thiefBug',
  count: 6,
  circleRadiusPx: 90,
  maxSummonedAlive: 18,
  telegraphMs: 500,
  recoverMs: 300,
  cooldownMs: 12000,
  firstUseMs: 5000,
  minPhase: 1,
  once: false,
  damaging: false,
  walksDuringTelegraph: false,
} as unknown as BossSkillDef;

const GOLDEN_RUSH = {
  id: 'goldenRush',
  kind: 'charge',
  minRangePx: 120,
  maxRangePx: 450,
  dashPx: 300,
  dashMs: 500,
  widthPx: 80,
  damage: 25,
  telegraphMs: 900,
  recoverMs: 600,
  cooldownMs: 6000,
  firstUseMs: 3000,
  minPhase: 1,
  once: false,
  damaging: true,
  walksDuringTelegraph: false,
} as unknown as BossSkillDef;

const defOf = (...skills: BossSkillDef[]): BossDef => ({
  skills,
  phase2HpFraction: 0.5,
  phase2CooldownFactor: 0.7,
});

const GTB = defOf(POWER_UP, GOLDEN_SHELL, SUMMON_BROOD, GOLDEN_RUSH);
const POWER_UP_INDEX = 0;
const SHELL_INDEX = 1;
const BROOD_INDEX = 2;
const RUSH_INDEX = 3;

/** Rush-only def: index 0 is the rush. */
const RUSH_ONLY = defOf(GOLDEN_RUSH);

function makeInput(over: Partial<BossInput> = {}): BossInput {
  return {
    dx: 300,
    dy: 0,
    onScreen: true,
    hpFraction: 1,
    bossX: 0,
    bossY: 0,
    bossRadius: BOSS_RADIUS,
    pushed: false,
    held: false,
    aimX: 0,
    aimY: 0,
    ...over,
  };
}

function makeBrain(def: BossDef | null, nowMs = 0): BossBrain {
  const brain = new BossBrain();
  resetBrain(brain, def, nowMs);
  return brain;
}

interface Logged {
  atMs: number;
  event: Event;
}

/** Calls stepBoss at every `stepMs` from `fromMs` to `toMs` inclusive; returns the non-'none' events. */
function advance(
  brain: BossBrain,
  input: BossInput,
  fromMs: number,
  toMs: number,
  stepMs = 1,
): Logged[] {
  const log: Logged[] = [];
  for (let now = fromMs; now <= toMs; now += stepMs) {
    const event = stepBoss(brain, input, now);
    if (event !== 'none') log.push({ atMs: now, event });
  }
  return log;
}

const eventNames = (log: Logged[]) => log.map((entry) => entry.event);
const timeOf = (log: Logged[], event: Event) => log.find((entry) => entry.event === event)?.atMs;

/** Steps 1 ms at a time until `event` fires; returns the time it fired. */
function runUntil(brain: BossBrain, input: BossInput, fromMs: number, event: Event): number {
  for (let now = fromMs; now < fromMs + 60000; now++) {
    if (stepBoss(brain, input, now) === event) return now;
  }
  throw new Error(`event ${event} never fired`);
}

describe('AC-1: reset', () => {
  it('AC-1: resetBrain starts in chase, phase 1, with every first use at spawn + firstUseMs', () => {
    const brain = makeBrain(GTB, 1234);
    expect(brain.state).toBe('chase');
    expect(brain.phase).toBe(1);
    expect(brain.startedAtMs).toBe(1234);
    expect(brain.readyAtMs[POWER_UP_INDEX]).toBe(1234);
    expect(brain.readyAtMs[SHELL_INDEX]).toBe(1234 + 8000);
    expect(brain.readyAtMs[BROOD_INDEX]).toBe(1234 + 5000);
    expect(brain.readyAtMs[RUSH_INDEX]).toBe(1234 + 3000);
    expect(brain.poweredUp).toBe(false);
  });

  it('AC-1: a reset clears a finished fight (phase, power up, once flags, state)', () => {
    const brain = makeBrain(GTB, 0);
    stepBoss(brain, makeInput({ hpFraction: 0.3 }), 20000);
    expect(brain.phase).toBe(2);
    resetBrain(brain, GTB, 50000);
    expect(brain.phase).toBe(1);
    expect(brain.state).toBe('chase');
    expect(brain.poweredUp).toBe(false);
    expect(brain.usedOnce[POWER_UP_INDEX]).toBe(0);
  });
});

describe('AC-1: Golden Rush sequence', () => {
  it('AC-1: chase -> telegraph 900 -> act 500 -> recover 600 -> chase, first use at 3000', () => {
    const brain = makeBrain(RUSH_ONLY);
    const log = advance(brain, makeInput(), 0, 6000);
    expect(log).toEqual([
      { atMs: 3000, event: 'telegraph' },
      { atMs: 3900, event: 'act' },
      { atMs: 4400, event: 'recover' },
      { atMs: 5000, event: 'chase' },
    ]);
  });

  it('AC-1: nothing is picked one ms before the first-use delay', () => {
    const brain = makeBrain(RUSH_ONLY);
    expect(advance(brain, makeInput(), 0, 2999)).toEqual([]);
    expect(brain.state).toBe('chase');
  });

  it('AC-1: the states in between are telegraph, act, recover', () => {
    const brain = makeBrain(RUSH_ONLY);
    advance(brain, makeInput(), 0, 3000);
    expect(brain.state).toBe('telegraph');
    advance(brain, makeInput(), 3001, 3899);
    expect(brain.state).toBe('telegraph');
    advance(brain, makeInput(), 3900, 3900);
    expect(brain.state).toBe('act');
    advance(brain, makeInput(), 3901, 4399);
    expect(brain.state).toBe('act');
    advance(brain, makeInput(), 4400, 4400);
    expect(brain.state).toBe('recover');
    advance(brain, makeInput(), 4401, 4999);
    expect(brain.state).toBe('recover');
    advance(brain, makeInput(), 5000, 5000);
    expect(brain.state).toBe('chase');
  });

  it('AC-1: the cooldown starts when the act starts (ready again at act start + 6000)', () => {
    const brain = makeBrain(RUSH_ONLY);
    advance(brain, makeInput(), 0, 3899);
    expect(brain.readyAtMs[0]).toBeLessThanOrEqual(3000); // not started yet during the telegraph
    advance(brain, makeInput(), 3900, 3900);
    expect(brain.readyAtMs[0]).toBe(3900 + 6000);
    expect(advance(brain, makeInput(), 3901, 9899).filter((e) => e.event === 'telegraph')).toEqual(
      [],
    );
    expect(stepBoss(brain, makeInput(), 9900)).toBe('telegraph');
  });

  it('AC-1: phase ends are scheduled from the previous phase end, so coarse steps do not drift', () => {
    const brain = makeBrain(RUSH_ONLY);
    const log = advance(brain, makeInput(), 0, 5100, 17);
    const pickAtMs = timeOf(log, 'telegraph')!; // first call at or after 3000
    expect(pickAtMs).toBeGreaterThanOrEqual(3000);
    expect(pickAtMs).toBeLessThan(3000 + 17);
    expect(brain.readyAtMs[0]).toBe(pickAtMs + 900 + 6000);
  });

  it('AC-1: the rush locks direction and origin at the start of the telegraph', () => {
    const brain = makeBrain(RUSH_ONLY);
    advance(brain, makeInput({ dx: 240, dy: 320, bossX: 10, bossY: 20 }), 0, 3000);
    expect(brain.state).toBe('telegraph');
    expect(brain.dirX).toBeCloseTo(0.6, 9);
    expect(brain.dirY).toBeCloseTo(0.8, 9);
    expect(brain.originX).toBe(10);
    expect(brain.originY).toBe(20);
    // The player moves and the boss is pushed around: the lock stays.
    advance(brain, makeInput({ dx: -300, dy: 0, bossX: 99, bossY: 99 }), 3001, 3500);
    expect(brain.dirX).toBeCloseTo(0.6, 9);
    expect(brain.dirY).toBeCloseTo(0.8, 9);
    expect(brain.originX).toBe(10);
    expect(brain.originY).toBe(20);
  });

  it('AC-1: only one skill runs at a time (a ready skill waits for the recover to end)', () => {
    const def = defOf(GOLDEN_RUSH, { ...SUMMON_BROOD, firstUseMs: 3500 });
    const brain = makeBrain(def);
    const log = advance(brain, makeInput(), 0, 5000);
    // The brood is ready at 3500, mid-telegraph, but only starts once the rush is over (5000).
    expect(eventNames(log)).toEqual(['telegraph', 'act', 'recover', 'chase']);
    expect(stepBoss(brain, makeInput(), 5001)).toBe('telegraph');
    expect(brain.skillIndex).toBe(1);
  });
});

describe('AC-1: conditions', () => {
  const pickedAt = (dx: number, dy: number, onScreen: boolean): Event => {
    const brain = makeBrain(RUSH_ONLY);
    return stepBoss(brain, makeInput({ dx, dy, onScreen }), 3000);
  };

  it('AC-1: no rush at 119 px, a rush at 120 px', () => {
    expect(pickedAt(119, 0, true)).toBe('none');
    expect(pickedAt(120, 0, true)).toBe('telegraph');
  });

  it('AC-1: a rush at 450 px, none at 451 px', () => {
    expect(pickedAt(450, 0, true)).toBe('telegraph');
    expect(pickedAt(451, 0, true)).toBe('none');
  });

  it('AC-1: the distance is centre to centre on both axes (dx 90, dy 120 is 150 px: in range)', () => {
    expect(pickedAt(90, 120, true)).toBe('telegraph');
    expect(pickedAt(60, 80, true)).toBe('none'); // 100 px
  });

  it('AC-1: no skill starts while the boss is off screen, and it starts once it is on screen', () => {
    const brain = makeBrain(RUSH_ONLY);
    expect(advance(brain, makeInput({ onScreen: false }), 0, 6000)).toEqual([]);
    expect(stepBoss(brain, makeInput({ onScreen: true }), 6001)).toBe('telegraph');
  });

  it('AC-1: going off screen mid-skill does not cancel it', () => {
    const brain = makeBrain(RUSH_ONLY);
    const log = advance(brain, makeInput(), 0, 3000);
    expect(eventNames(log)).toEqual(['telegraph']);
    const rest = advance(brain, makeInput({ onScreen: false }), 3001, 5000);
    expect(eventNames(rest)).toEqual(['act', 'recover', 'chase']);
  });

  it('AC-1: a skill without a distance condition (shell) starts at any distance', () => {
    const brain = makeBrain(defOf(GOLDEN_SHELL));
    expect(stepBoss(brain, makeInput({ dx: 2000, dy: 0 }), 8000)).toBe('telegraph');
  });

  it('AC-1: no skill is picked while the boss is held in chase', () => {
    const brain = makeBrain(RUSH_ONLY);
    expect(advance(brain, makeInput({ held: true }), 0, 5000)).toEqual([]);
    expect(stepBoss(brain, makeInput({ held: false }), 5001)).toBe('telegraph');
  });

  it('AC-1: no skill is picked while the boss is pushed in chase', () => {
    const brain = makeBrain(RUSH_ONLY);
    expect(advance(brain, makeInput({ pushed: true }), 0, 5000)).toEqual([]);
    expect(stepBoss(brain, makeInput({ pushed: false }), 5001)).toBe('telegraph');
  });
});

describe('AC-1: priority', () => {
  it('AC-1: with everything ready in phase 1 the order is Golden Shell, Summon Brood, Golden Rush', () => {
    const brain = makeBrain(GTB);
    const input = makeInput();
    const picks: number[] = [];
    for (let now = 20000; now <= 32000 && picks.length < 3; now++) {
      if (stepBoss(brain, input, now) === 'telegraph') picks.push(brain.skillIndex);
    }
    expect(picks).toEqual([SHELL_INDEX, BROOD_INDEX, RUSH_INDEX]);
  });

  it('AC-1: Power Up is never picked in phase 1', () => {
    const brain = makeBrain(GTB);
    const picks: number[] = [];
    for (let now = 0; now <= 60000; now++) {
      if (stepBoss(brain, makeInput(), now) === 'telegraph') picks.push(brain.skillIndex);
    }
    expect(picks.length).toBeGreaterThan(0);
    expect(picks).not.toContain(POWER_UP_INDEX);
  });

  it('AC-1: the choice is deterministic (two brains driven alike pick alike)', () => {
    const run = () => {
      const brain = makeBrain(GTB);
      const picks: number[] = [];
      for (let now = 0; now <= 40000; now++) {
        if (stepBoss(brain, makeInput(), now) === 'telegraph') picks.push(brain.skillIndex);
      }
      return picks;
    };
    expect(run()).toEqual(run());
  });
});

describe('AC-1 / AC-5: phase 2', () => {
  it('AC-1: phase 2 starts at exactly 50 % HP, not above', () => {
    const above = makeBrain(GTB);
    stepBoss(above, makeInput({ hpFraction: 0.5000001 }), 10);
    expect(above.phase).toBe(1);
    const exact = makeBrain(GTB);
    stepBoss(exact, makeInput({ hpFraction: 0.5 }), 10);
    expect(exact.phase).toBe(2);
  });

  it('AC-1: a hook spawn with hp 400 of 800 (fraction 0.5) is in phase 2 on its first step', () => {
    const brain = makeBrain(GTB);
    stepBoss(brain, makeInput({ hpFraction: 400 / 800 }), 0);
    expect(brain.phase).toBe(2);
  });

  it('AC-1: phase 2 is permanent (healing back above 50 % keeps it)', () => {
    const brain = makeBrain(GTB);
    stepBoss(brain, makeInput({ hpFraction: 0.4 }), 10);
    stepBoss(brain, makeInput({ hpFraction: 0.9 }), 11);
    expect(brain.phase).toBe(2);
  });

  it('AC-1: the first choice in phase 2 is Power Up, once, then the usual order', () => {
    const brain = makeBrain(GTB);
    const input = makeInput({ hpFraction: 0.4 });
    const picks: number[] = [];
    for (let now = 20000; now <= 60000 && picks.length < 5; now++) {
      if (stepBoss(brain, input, now) === 'telegraph') picks.push(brain.skillIndex);
    }
    expect(picks.slice(0, 4)).toEqual([POWER_UP_INDEX, SHELL_INDEX, BROOD_INDEX, RUSH_INDEX]);
    expect(picks.filter((index) => index === POWER_UP_INDEX)).toHaveLength(1);
  });

  it('AC-1: Power Up is the pick as soon as phase 2 starts (first use 0), even at spawn time', () => {
    const brain = makeBrain(GTB);
    expect(stepBoss(brain, makeInput({ hpFraction: 0.5 }), 0)).toBe('telegraph');
    expect(brain.skillIndex).toBe(POWER_UP_INDEX);
  });

  it('AC-5: Power Up makes the speed factor 1.25 for the rest of the fight', () => {
    const brain = makeBrain(defOf(POWER_UP));
    const input = makeInput({ hpFraction: 0.4 });
    expect(bossSpeedFactor(brain)).toBe(1);
    advance(brain, input, 0, 400);
    expect(bossSpeedFactor(brain)).toBe(1); // still in the telegraph
    advance(brain, input, 401, 600);
    expect(bossSpeedFactor(brain)).toBe(1.25);
    advance(brain, input, 601, 100000, 7);
    expect(bossSpeedFactor(brain)).toBe(1.25);
    expect(brain.state).toBe('chase');
  });

  it('AC-5: a Power Up cancelled by a stun is not used up and is picked again', () => {
    const brain = makeBrain(defOf(POWER_UP));
    const input = makeInput({ hpFraction: 0.4 });
    expect(stepBoss(brain, input, 100)).toBe('telegraph');
    stepBoss(brain, makeInput({ hpFraction: 0.4, held: true }), 200);
    expect(brain.poweredUp).toBe(false);
    expect(brain.usedOnce[0]).toBe(0);
    let again = false;
    for (let now = 201; now < 400 && !again; now++) {
      again = stepBoss(brain, input, now) === 'telegraph';
    }
    expect(again).toBe(true);
    expect(brain.skillIndex).toBe(0);
  });

  it('AC-5: phase 2 cooldowns are x0.7 (rush 4200, brood 8400, shell 10500)', () => {
    const rushBrain = makeBrain(RUSH_ONLY);
    advance(rushBrain, makeInput({ hpFraction: 0.5 }), 0, 3900);
    expect(rushBrain.readyAtMs[0]).toBe(3900 + 4200);

    const broodBrain = makeBrain(defOf(SUMMON_BROOD));
    advance(broodBrain, makeInput({ hpFraction: 0.5 }), 0, 5500);
    expect(broodBrain.readyAtMs[0]).toBe(5500 + 8400);

    const shellBrain = makeBrain(defOf(GOLDEN_SHELL));
    advance(shellBrain, makeInput({ hpFraction: 0.5 }), 0, 8500);
    expect(shellBrain.readyAtMs[0]).toBe(8500 + 10500);
  });

  it('AC-5: phase 1 cooldowns are untouched (control)', () => {
    const brain = makeBrain(RUSH_ONLY);
    advance(brain, makeInput({ hpFraction: 0.51 }), 0, 3900);
    expect(brain.readyAtMs[0]).toBe(3900 + 6000);
  });

  it('AC-1: phase 2 cooldowns are rounded to whole ms (1001 x 0.7 = 700.7 -> 701)', () => {
    const odd = { ...GOLDEN_RUSH, cooldownMs: 1001, firstUseMs: 0, telegraphMs: 100 };
    const brain = makeBrain(defOf(odd));
    advance(brain, makeInput({ hpFraction: 0.4 }), 0, 100);
    expect(brain.readyAtMs[0]).toBe(100 + 701);
  });
});

describe('AC-1 / AC-5: cancel on a hold (stun)', () => {
  it('AC-5: a stun during the telegraph cancels it: recover, no dash, cooldown kept', () => {
    const brain = makeBrain(RUSH_ONLY);
    const log = advance(brain, makeInput(), 0, 3499);
    expect(eventNames(log)).toEqual(['telegraph']);
    expect(stepBoss(brain, makeInput({ held: true }), 3500)).toBe('cancel');
    expect(brain.state).toBe('recover');
    expect(isArmoured(brain)).toBe(false);
    expect(brain.readyAtMs[0]).toBe(3500 + 6000); // the cooldown started at the cancel
    const rest = advance(brain, makeInput(), 3501, 4200);
    expect(eventNames(rest)).toEqual(['chase']); // no act, no dash
    expect(timeOf(rest, 'chase')).toBe(3500 + 600);
  });

  it('AC-5: a stun during the dash cancels it with no hit and keeps the act-start cooldown', () => {
    const brain = makeBrain(RUSH_ONLY);
    advance(brain, makeInput(), 0, 4000);
    expect(brain.state).toBe('act');
    const overlapping = makeInput({ dx: 20, dy: 0, bossX: 280, held: true });
    expect(stepBoss(brain, overlapping, 4100)).toBe('cancel');
    expect(brain.rushHitThisStep).toBe(false);
    expect(brain.state).toBe('recover');
    expect(brain.readyAtMs[0]).toBe(3900 + 6000);
    expect(timeOf(advance(brain, makeInput(), 4101, 4800), 'chase')).toBe(4100 + 600);
  });

  it('AC-5: a stun during a push still cancels (held wins over pushed)', () => {
    const brain = makeBrain(RUSH_ONLY);
    advance(brain, makeInput(), 0, 3100);
    expect(stepBoss(brain, makeInput({ held: true, pushed: true }), 3200)).toBe('cancel');
    expect(brain.state).toBe('recover');
  });

  it('AC-5: a push alone (super armour) cancels nothing, in telegraph or act', () => {
    const brain = makeBrain(RUSH_ONLY);
    const pushed = makeInput({ pushed: true });
    advance(brain, makeInput(), 0, 3100);
    const log = advance(brain, pushed, 3101, 5000);
    expect(eventNames(log)).toEqual(['act', 'recover', 'chase']);
  });

  it('AC-5: a stun at the exact end of the telegraph cancels before the dash starts', () => {
    const brain = makeBrain(RUSH_ONLY);
    advance(brain, makeInput(), 0, 3899);
    expect(stepBoss(brain, makeInput({ held: true }), 3900)).toBe('cancel');
    expect(brain.state).toBe('recover');
    expect(brain.readyAtMs[0]).toBe(3900 + 6000);
  });

  it('AC-5: cancelSkill (boss recycle) cancels like a hold and the next step reports it once', () => {
    const brain = makeBrain(RUSH_ONLY);
    advance(brain, makeInput(), 0, 3200);
    expect(isArmoured(brain)).toBe(true);
    cancelSkill(brain, 3200);
    expect(brain.state).toBe('recover');
    expect(stepBoss(brain, makeInput(), 3201)).toBe('cancel');
    expect(stepBoss(brain, makeInput(), 3202)).toBe('none');
    expect(brain.readyAtMs[0]).toBe(3200 + 6000);
  });
});

describe('AC-1: rush hit test', () => {
  it('AC-1: rushHits - on the path, on the radius edge, just outside', () => {
    // Swept path: locked origin (0, 0) -> boss centre (200, 0).
    expect(rushHits(0, 0, 200, 0, 100, 0, 40)).toBe(true);
    expect(rushHits(0, 0, 200, 0, 100, 40, 40)).toBe(true); // exactly the radius
    expect(rushHits(0, 0, 200, 0, 100, -40, 40)).toBe(true);
    expect(rushHits(0, 0, 200, 0, 100, 40.01, 40)).toBe(false);
    expect(rushHits(0, 0, 200, 0, 100, -40.01, 40)).toBe(false);
  });

  it('AC-1: rushHits - a point ahead of the boss is not hit yet; behind the origin only by radius', () => {
    expect(rushHits(0, 0, 200, 0, 250, 0, 40)).toBe(false); // 50 ahead of the boss
    expect(rushHits(0, 0, 200, 0, 240, 0, 40)).toBe(true); // exactly the radius ahead
    expect(rushHits(0, 0, 200, 0, 241, 0, 40)).toBe(false);
    expect(rushHits(0, 0, 200, 0, -40, 0, 40)).toBe(true);
    expect(rushHits(0, 0, 200, 0, -41, 0, 40)).toBe(false);
  });

  it('AC-1: rushHits - works on a diagonal path and with a zero-length sweep', () => {
    expect(rushHits(0, 0, 60, 80, 30, 40, 40)).toBe(true);
    expect(rushHits(0, 0, 60, 80, 80, -20, 40)).toBe(false);
    expect(rushHits(10, 10, 10, 10, 10, 49, 40)).toBe(true);
    expect(rushHits(10, 10, 10, 10, 10, 51, 40)).toBe(false);
  });

  /**
   * Drives one full rush with the player standing still at (playerX, playerY) and the boss moving
   * 0.6 px per ms from the origin during the act. Returns the offsets (ms into the act) where
   * `rushHitThisStep` was true and the event of the last act call.
   */
  function driveRush(brain: BossBrain, fromMs: number, playerX: number, playerY: number) {
    const idle = makeInput({ dx: playerX, dy: playerY });
    const pick = runUntil(brain, idle, fromMs, 'telegraph');
    const actAt = runUntil(brain, idle, pick + 1, 'act');
    expect(actAt).toBe(pick + 900);
    const hitsAt: number[] = [];
    let lastEvent: Event = 'act';
    for (let offset = 1; offset <= 500; offset++) {
      const bossX = 0.6 * offset;
      const input = makeInput({ bossX, bossY: 0, dx: playerX - bossX, dy: playerY });
      lastEvent = stepBoss(brain, input, actAt + offset);
      if (brain.rushHitThisStep) hitsAt.push(offset);
    }
    return { hitsAt, lastEvent, actAt };
  }

  it('AC-1: the player centre within the radius of the swept path is hit, once per rush', () => {
    const brain = makeBrain(RUSH_ONLY);
    const { hitsAt } = driveRush(brain, 0, 300, 0);
    // The boss centre reaches 260 px (40 px short of the player) at 434 ms: 0.6 x 434 = 260.4.
    expect(hitsAt).toEqual([434]);
  });

  it('AC-1: a player 41 px off the path is never hit, 39 px off is', () => {
    expect(driveRush(makeBrain(RUSH_ONLY), 0, 150, 41).hitsAt).toEqual([]);
    expect(driveRush(makeBrain(RUSH_ONLY), 0, 150, 39).hitsAt.length).toBe(1);
  });

  it('AC-1: a point beyond the end of the dash (more than the radius) is never hit', () => {
    expect(driveRush(makeBrain(RUSH_ONLY), 0, 341, 0).hitsAt).toEqual([]);
  });

  it('AC-1: a player only touched on the call where the act ends is still hit', () => {
    const brain = makeBrain(RUSH_ONLY);
    // The boss centre is 299.4 px at 499 ms (40.6 from the player) and 300 px at 500 ms (40.0).
    const { hitsAt, lastEvent } = driveRush(brain, 0, 340, 0);
    expect(hitsAt).toEqual([500]);
    expect(lastEvent).toBe('recover');
  });

  it('AC-1: rushHitThisStep is false in the telegraph even with the boss on the player', () => {
    const brain = makeBrain(RUSH_ONLY);
    advance(brain, makeInput(), 0, 3000);
    for (let now = 3001; now < 3900; now += 50) {
      stepBoss(brain, makeInput({ dx: 5, dy: 0 }), now);
      expect(brain.rushHitThisStep).toBe(false);
    }
  });

  it('AC-1: the hit allowance resets for the next rush', () => {
    const brain = makeBrain(RUSH_ONLY);
    expect(driveRush(brain, 0, 300, 0).hitsAt).toEqual([434]);
    // The next rush is ready 6000 ms after the first act start (3900).
    expect(driveRush(brain, 5000, 300, 0).hitsAt).toEqual([434]);
  });
});

describe('AC-3 / AC-4: Golden Shell and Summon Brood in the machine', () => {
  it('AC-3: the shell goes up at the end of the 500 ms telegraph and lasts 3000 ms', () => {
    const brain = makeBrain(defOf(GOLDEN_SHELL));
    const input = makeInput();
    advance(brain, input, 0, 8000);
    expect(brain.state).toBe('telegraph');
    expect(shellActive(brain, 8200)).toBe(false);
    advance(brain, input, 8001, 8499);
    expect(bossDamageTakenFactor(brain, 8499, true)).toBe(1);
    advance(brain, input, 8500, 8502);
    expect(brain.state).toBe('chase'); // returns to chase at once
    expect(shellActive(brain, 8500)).toBe(true);
    expect(shellActive(brain, 11499)).toBe(true);
    expect(shellActive(brain, 11500)).toBe(false);
  });

  it('AC-3: bossDamageTakenFactor is 0.25 for magic while the shell is up, 1 for physical and after', () => {
    const brain = makeBrain(defOf(GOLDEN_SHELL));
    expect(bossDamageTakenFactor(brain, 100, true)).toBe(1); // no shell yet
    advance(brain, makeInput(), 0, 8502);
    expect(bossDamageTakenFactor(brain, 9000, true)).toBe(0.25);
    expect(bossDamageTakenFactor(brain, 9000, false)).toBe(1);
    expect(bossDamageTakenFactor(brain, 11499, true)).toBe(0.25);
    expect(bossDamageTakenFactor(brain, 11500, true)).toBe(1);
    expect(bossDamageTakenFactor(brain, 11500, false)).toBe(1);
  });

  it('AC-3: the shell cooldown is 15000 from the act start', () => {
    const brain = makeBrain(defOf(GOLDEN_SHELL));
    advance(brain, makeInput(), 0, 8500);
    expect(brain.readyAtMs[0]).toBe(8500 + 15000);
  });

  it('AC-3: a Golden Rush can run while the shell is up', () => {
    const shellFirst = { ...GOLDEN_SHELL, firstUseMs: 0 } as BossSkillDef;
    const rushSoon = { ...GOLDEN_RUSH, firstUseMs: 600 } as BossSkillDef;
    const brain = makeBrain(defOf(shellFirst, rushSoon));
    const input = makeInput();
    expect(stepBoss(brain, input, 0)).toBe('telegraph');
    expect(brain.skillIndex).toBe(0);
    const rushPick = runUntil(brain, input, 1, 'telegraph');
    expect(brain.skillIndex).toBe(1);
    expect(shellActive(brain, rushPick)).toBe(true);
  });

  it('AC-4: Summon Brood telegraphs 500 ms, acts, recovers 300, cooldown 12000', () => {
    const brain = makeBrain(defOf(SUMMON_BROOD));
    const log = advance(brain, makeInput(), 0, 6000);
    expect(eventNames(log)).toEqual(['telegraph', 'act', 'recover', 'chase']);
    expect(timeOf(log, 'telegraph')).toBe(5000);
    expect(timeOf(log, 'act')).toBe(5500);
    expect(timeOf(log, 'chase')!).toBeGreaterThanOrEqual(5800);
    expect(timeOf(log, 'chase')!).toBeLessThanOrEqual(5801);
    expect(brain.readyAtMs[0]).toBe(5500 + 12000);
  });
});

describe('AC-1: helpers', () => {
  it('AC-1: isArmoured is true in telegraph and act only, isDashing in a charge act only', () => {
    const brain = makeBrain(RUSH_ONLY);
    expect([isArmoured(brain), isDashing(brain)]).toEqual([false, false]);
    advance(brain, makeInput(), 0, 3000);
    expect([isArmoured(brain), isDashing(brain)]).toEqual([true, false]);
    advance(brain, makeInput(), 3001, 3900);
    expect([isArmoured(brain), isDashing(brain)]).toEqual([true, true]);
    advance(brain, makeInput(), 3901, 4400);
    expect([isArmoured(brain), isDashing(brain)]).toEqual([false, false]); // recover
  });

  it('AC-1: a self skill telegraph is armoured but never dashing', () => {
    const brain = makeBrain(defOf(GOLDEN_SHELL));
    advance(brain, makeInput(), 0, 8100);
    expect([isArmoured(brain), isDashing(brain)]).toEqual([true, false]);
  });

  it('AC-1: isFullyOnScreen is true while boss centre +- radius is inside 960 x 540 around the player', () => {
    // Half view 480 x 270, boss radius 40: centre offset up to 440 / 230.
    expect(isFullyOnScreen(440, 0, 40, 0, 0, VIEW)).toBe(true);
    expect(isFullyOnScreen(441, 0, 40, 0, 0, VIEW)).toBe(false);
    expect(isFullyOnScreen(-440, 0, 40, 0, 0, VIEW)).toBe(true);
    expect(isFullyOnScreen(-441, 0, 40, 0, 0, VIEW)).toBe(false);
    expect(isFullyOnScreen(0, 230, 40, 0, 0, VIEW)).toBe(true);
    expect(isFullyOnScreen(0, 231, 40, 0, 0, VIEW)).toBe(false);
    expect(isFullyOnScreen(0, -231, 40, 0, 0, VIEW)).toBe(false);
  });

  it('AC-1: isFullyOnScreen follows the player (the camera is centred on it)', () => {
    expect(isFullyOnScreen(1440, 100, 40, 1000, 100, VIEW)).toBe(true);
    expect(isFullyOnScreen(1441, 100, 40, 1000, 100, VIEW)).toBe(false);
  });

  it('AC-4: summonPoint spaces points evenly from angle 0 with no randomness', () => {
    const out = { x: 0, y: 0 };
    summonPoint(100, 200, 6, 90, 0, out);
    expect(out.x).toBeCloseTo(190, 9);
    expect(out.y).toBeCloseTo(200, 9);
    summonPoint(100, 200, 6, 90, 1, out);
    expect(out.x).toBeCloseTo(100 + 90 * Math.cos(Math.PI / 3), 9);
    expect(out.y).toBeCloseTo(200 + 90 * Math.sin(Math.PI / 3), 9);
    summonPoint(100, 200, 6, 90, 3, out);
    expect(out.x).toBeCloseTo(10, 9);
    expect(out.y).toBeCloseTo(200, 9);
  });

  it('AC-4: all 6 summon points are 90 px from the centre at k x 60 degrees', () => {
    const out = { x: 0, y: 0 };
    for (let index = 0; index < 6; index++) {
      summonPoint(-50, 30, 6, 90, index, out);
      expect(Math.hypot(out.x + 50, out.y - 30)).toBeCloseTo(90, 9);
      const degrees = ((Math.atan2(out.y - 30, out.x + 50) * 180) / Math.PI + 360) % 360;
      expect(degrees).toBeCloseTo(index * 60, 6);
    }
  });

  it('AC-4: summonPoint with another count (3) uses 120 degrees', () => {
    const out = { x: 0, y: 0 };
    summonPoint(0, 0, 3, 90, 1, out);
    expect(out.x).toBeCloseTo(-45, 9);
    expect(out.y).toBeCloseTo(90 * Math.sin((2 * Math.PI) / 3), 9);
  });
});
