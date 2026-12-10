import { describe, expect, it } from 'vitest';
import {
  circleTouchesWall,
  placeWall,
  type WallPlacement,
  type WallRect,
} from '../../../src/enemies/rules/fireWall';
import {
  BossBrain,
  cancelSkill,
  resetBrain,
  stepBoss,
} from '../../../src/enemies/rules/bossMachine';
import type { BossDef, BossInput, BossSkillDef } from '../../../src/enemies/rules/bossTypes';

// Slice 16b (docs/slices/16b-player-statuses-fire-wall.md) AC-1: Fire Wall placement, the
// circle-vs-rectangle touch test and the `wall` skill in the boss machine.

const AHEAD_PX = 120;

function emptyPlacement(): WallPlacement {
  return { centerX: 0, centerY: 0, axisX: 0, axisY: 0 };
}

interface PlaceArgs {
  playerX?: number;
  playerY?: number;
  aimX?: number;
  aimY?: number;
  bossX?: number;
  bossY?: number;
}

function place(args: PlaceArgs): WallPlacement {
  const out = emptyPlacement();
  placeWall(
    {
      playerX: args.playerX ?? 0,
      playerY: args.playerY ?? 0,
      aimX: args.aimX ?? 0,
      aimY: args.aimY ?? 0,
      bossX: args.bossX ?? 0,
      bossY: args.bossY ?? 0,
    },
    AHEAD_PX,
    out,
  );
  return out;
}

describe('AC-1: placeWall', () => {
  it('AC-1: moving east puts the centre 120 px east of the player, the axis points south (perpendicular)', () => {
    const wall = place({ playerX: 50, playerY: 30, aimX: 1, aimY: 0, bossX: -400, bossY: 200 });
    expect(wall.centerX).toBeCloseTo(170, 9);
    expect(wall.centerY).toBeCloseTo(30, 9);
    expect(wall.axisX).toBeCloseTo(0, 9);
    expect(Math.abs(wall.axisY)).toBeCloseTo(1, 9);
  });

  it('AC-1: the axis is d rotated by 90 degrees: (-d.y, d.x)', () => {
    const wall = place({ aimX: 1, aimY: 0 });
    expect(wall.axisX).toBeCloseTo(0, 9);
    expect(wall.axisY).toBeCloseTo(1, 9);
    const north = place({ aimX: 0, aimY: -1 });
    expect(north.centerX).toBeCloseTo(0, 9);
    expect(north.centerY).toBeCloseTo(-120, 9);
    expect(north.axisX).toBeCloseTo(1, 9);
    expect(north.axisY).toBeCloseTo(0, 9);
  });

  it('AC-1: a diagonal aim keeps a unit axis and puts the centre 120 px along d', () => {
    const root = Math.SQRT1_2;
    const wall = place({ playerX: 10, playerY: -20, aimX: root, aimY: root });
    expect(wall.centerX).toBeCloseTo(10 + 120 * root, 9);
    expect(wall.centerY).toBeCloseTo(-20 + 120 * root, 9);
    expect(Math.hypot(wall.axisX, wall.axisY)).toBeCloseTo(1, 9);
    expect(wall.axisX * root + wall.axisY * root).toBeCloseTo(0, 9); // perpendicular to d
  });

  it('AC-1: the aim wins over the boss direction when the player has moved', () => {
    const wall = place({ playerX: 0, playerY: 0, aimX: -1, aimY: 0, bossX: 300, bossY: 0 });
    expect(wall.centerX).toBeCloseTo(-120, 9);
    expect(wall.centerY).toBeCloseTo(0, 9);
  });

  it('AC-1: aim (0, 0) falls back to the direction from the boss to the player', () => {
    const wall = place({ playerX: 0, playerY: 0, aimX: 0, aimY: 0, bossX: -300, bossY: 0 });
    expect(wall.centerX).toBeCloseTo(120, 9); // boss is west, so d points east
    expect(wall.centerY).toBeCloseTo(0, 9);
    expect(wall.axisX).toBeCloseTo(0, 9);
    expect(Math.abs(wall.axisY)).toBeCloseTo(1, 9);
    const south = place({ playerX: 0, playerY: 0, bossX: 0, bossY: -300 });
    expect(south.centerX).toBeCloseTo(0, 9);
    expect(south.centerY).toBeCloseTo(120, 9);
  });

  it('AC-1: the fallback direction is a unit vector for a diagonal boss offset', () => {
    const wall = place({ playerX: 0, playerY: 0, bossX: -30, bossY: -40 }); // d = (0.6, 0.8)
    expect(wall.centerX).toBeCloseTo(72, 9);
    expect(wall.centerY).toBeCloseTo(96, 9);
  });

  it('AC-1: no aim and the boss exactly on the player gives d = (1, 0)', () => {
    const wall = place({ playerX: 5, playerY: 5, bossX: 5, bossY: 5 });
    expect(wall.centerX).toBeCloseTo(125, 9);
    expect(wall.centerY).toBeCloseTo(5, 9);
    expect(Number.isFinite(wall.axisX) && Number.isFinite(wall.axisY)).toBe(true);
  });

  it('AC-1: placeWall writes into `out` and the result does not depend on its old content', () => {
    const out: WallPlacement = { centerX: 999, centerY: -999, axisX: 5, axisY: 5 };
    placeWall({ playerX: 0, playerY: 0, aimX: 1, aimY: 0, bossX: 0, bossY: 0 }, AHEAD_PX, out);
    expect(out.centerX).toBeCloseTo(120, 9);
    expect(out.centerY).toBeCloseTo(0, 9);
  });
});

// A 200 x 24 wall centred at the origin running north-south (the wall of a player moving east),
// then the same rotated to run west-east.
function verticalWall(): WallRect {
  return { centerX: 0, centerY: 0, axisX: 0, axisY: 1, halfLength: 100, halfThickness: 12 };
}
function horizontalWall(): WallRect {
  return { centerX: 0, centerY: 0, axisX: 1, axisY: 0, halfLength: 100, halfThickness: 12 };
}

describe('AC-1: circleTouchesWall (player body radius 14)', () => {
  const RADIUS = 14;

  it('AC-1: a circle centred inside the wall touches', () => {
    expect(circleTouchesWall(0, 0, RADIUS, verticalWall())).toBe(true);
    expect(circleTouchesWall(5, 60, RADIUS, verticalWall())).toBe(true);
  });

  it('AC-1: across the thickness: touching at exactly half thickness + radius, outside just beyond', () => {
    expect(circleTouchesWall(26, 0, RADIUS, verticalWall())).toBe(true); // 12 + 14, edge
    expect(circleTouchesWall(26.01, 0, RADIUS, verticalWall())).toBe(false);
    expect(circleTouchesWall(-26, 0, RADIUS, verticalWall())).toBe(true);
    expect(circleTouchesWall(-26.01, 0, RADIUS, verticalWall())).toBe(false);
  });

  it('AC-1: beyond an end: touching at half length + radius, outside just beyond, both ends', () => {
    expect(circleTouchesWall(0, 114, RADIUS, verticalWall())).toBe(true);
    expect(circleTouchesWall(0, 114.01, RADIUS, verticalWall())).toBe(false);
    expect(circleTouchesWall(0, -114, RADIUS, verticalWall())).toBe(true);
    expect(circleTouchesWall(0, -114.01, RADIUS, verticalWall())).toBe(false);
  });

  it('AC-1: a player 30 px past an end does not touch (the AC-5 setup)', () => {
    expect(circleTouchesWall(0, 130, RADIUS, verticalWall())).toBe(false);
  });

  it('AC-1: the corner is a rounded distance, not a square: (26, 114) is outside, (18, 108) inside', () => {
    expect(circleTouchesWall(26, 114, RADIUS, verticalWall())).toBe(false);
    // corner (12, 100); offset (6, 8) = 10 <= 14
    expect(circleTouchesWall(18, 108, RADIUS, verticalWall())).toBe(true);
  });

  it('AC-1: a zero radius circle touches only inside the rectangle', () => {
    expect(circleTouchesWall(12, 100, 0, verticalWall())).toBe(true); // on the corner
    expect(circleTouchesWall(12.01, 0, 0, verticalWall())).toBe(false);
  });

  it('AC-1: the test works in the wall frame: a horizontal wall mirrors the vertical results', () => {
    expect(circleTouchesWall(0, 26, RADIUS, horizontalWall())).toBe(true);
    expect(circleTouchesWall(0, 26.01, RADIUS, horizontalWall())).toBe(false);
    expect(circleTouchesWall(114, 0, RADIUS, horizontalWall())).toBe(true);
    expect(circleTouchesWall(114.01, 0, RADIUS, horizontalWall())).toBe(false);
  });

  it('AC-1: a translated wall tests relative to its own centre', () => {
    const wall: WallRect = { ...verticalWall(), centerX: 400, centerY: -200 };
    expect(circleTouchesWall(426, -200, RADIUS, wall)).toBe(true);
    expect(circleTouchesWall(427, -200, RADIUS, wall)).toBe(false);
    expect(circleTouchesWall(0, 0, RADIUS, wall)).toBe(false);
  });

  it('AC-1: a 45 degree wall: a point on the axis near the end touches, a point off to the side does not', () => {
    const root = Math.SQRT1_2;
    const wall: WallRect = {
      centerX: 0,
      centerY: 0,
      axisX: root,
      axisY: root,
      halfLength: 100,
      halfThickness: 12,
    };
    expect(circleTouchesWall(90 * root, 90 * root, RADIUS, wall)).toBe(true);
    expect(circleTouchesWall(60, -60, RADIUS, wall)).toBe(false); // 85 px off the axis
  });

  it('AC-1: a negative axis direction gives the same result as the positive one', () => {
    const flipped: WallRect = { ...verticalWall(), axisX: -0, axisY: -1 };
    for (const [px, py] of [
      [26, 0],
      [26.01, 0],
      [0, 114],
      [0, 114.01],
      [18, 108],
    ] as const) {
      expect(circleTouchesWall(px, py, RADIUS, flipped)).toBe(
        circleTouchesWall(px, py, RADIUS, verticalWall()),
      );
    }
  });
});

// The `wall` skill inside the pure machine, with a hand-built def (spec numbers).

const FIRE_WALL = {
  id: 'fireWall',
  kind: 'wall',
  telegraphMs: 900,
  recoverMs: 300,
  cooldownMs: 10000,
  firstUseMs: 0,
  minPhase: 2,
  once: false,
  damaging: true,
  walksDuringTelegraph: false,
  aheadPx: 120,
  lengthPx: 200,
  thicknessPx: 24,
  lifetimeMs: 3000,
  burnMs: 3000,
  burnPerTick: 4,
} as unknown as BossSkillDef;

const WALL_DEF: BossDef = {
  skills: [FIRE_WALL],
  phase2HpFraction: 0.5,
  phase2CooldownFactor: 0.7,
};

function makeInput(over: Partial<BossInput> = {}): BossInput {
  return {
    dx: 300,
    dy: 0,
    onScreen: true,
    hpFraction: 0.5,
    bossX: 100,
    bossY: 50,
    bossRadius: 40,
    pushed: false,
    held: false,
    aimX: 0,
    aimY: 0,
    ...over,
  };
}

function makeBrain(nowMs = 0): BossBrain {
  const brain = new BossBrain();
  resetBrain(brain, WALL_DEF, nowMs);
  return brain;
}

/** Steps 1 ms at a time from `fromMs` to `toMs` inclusive; returns the non-'none' events with their time. */
function advance(brain: BossBrain, input: BossInput, fromMs: number, toMs: number) {
  const log: { atMs: number; event: ReturnType<typeof stepBoss> }[] = [];
  for (let now = fromMs; now <= toMs; now++) {
    const event = stepBoss(brain, input, now);
    if (event !== 'none') log.push({ atMs: now, event });
  }
  return log;
}

describe('AC-1: the wall skill in the boss machine', () => {
  it('AC-1: it is not chosen in phase 1', () => {
    const brain = makeBrain();
    expect(advance(brain, makeInput({ hpFraction: 0.9 }), 0, 5000)).toEqual([]);
    expect(brain.state).toBe('chase');
  });

  it('AC-1: in phase 2 it is chosen on the first step (first use 0) and not while the boss is off screen', () => {
    const offScreen = makeBrain();
    expect(advance(offScreen, makeInput({ onScreen: false }), 0, 100)).toEqual([]);
    const brain = makeBrain();
    expect(stepBoss(brain, makeInput(), 0)).toBe('telegraph');
    expect(brain.state).toBe('telegraph');
    expect(brain.skillIndex).toBe(0);
  });

  it('AC-1: the placement is locked at the start of the telegraph from the player position and aim', () => {
    const brain = makeBrain();
    // Boss (100, 50), player = boss + (300, 0) = (400, 50), moving south.
    stepBoss(brain, makeInput({ aimX: 0, aimY: 1 }), 0);
    expect(brain.wall.centerX).toBeCloseTo(400, 9);
    expect(brain.wall.centerY).toBeCloseTo(50 + 120, 9);
    expect(Math.abs(brain.wall.axisX)).toBeCloseTo(1, 9);
    expect(brain.wall.axisY).toBeCloseTo(0, 9);
  });

  it('AC-1: the placement does not follow the player or the boss during the telegraph', () => {
    const brain = makeBrain();
    stepBoss(brain, makeInput({ aimX: 1, aimY: 0 }), 0);
    const locked = { ...brain.wall };
    advance(
      brain,
      makeInput({ dx: -500, dy: 200, bossX: -300, bossY: 70, aimX: 0, aimY: -1 }),
      1,
      899,
    );
    expect(brain.state).toBe('telegraph');
    expect({ ...brain.wall }).toEqual(locked);
  });

  it('AC-1: with no aim the placement uses the boss-to-player direction', () => {
    const brain = makeBrain();
    stepBoss(brain, makeInput({ dx: 0, dy: -300, aimX: 0, aimY: 0 }), 0); // player is north of the boss
    expect(brain.wall.centerX).toBeCloseTo(100, 9);
    expect(brain.wall.centerY).toBeCloseTo(50 - 300 - 120, 9);
  });

  it('AC-1: telegraph 900 ms, act at once, recover 300 ms, then chase', () => {
    const brain = makeBrain();
    const input = makeInput({ aimX: 1, aimY: 0 });
    const log = advance(brain, input, 0, 1300);
    expect(log.map((entry) => entry.event)).toEqual(['telegraph', 'act', 'recover', 'chase']);
    expect(log[0]!.atMs).toBe(0);
    expect(log[1]!.atMs).toBe(900); // act: the wall appears
    expect(log[2]!.atMs).toBeLessThanOrEqual(901); // the act lasts 0 ms: recover on the next call
    expect(log[3]!.atMs).toBe(900 + 300); // recover 300 ms after the act start
    expect(brain.actStartedAtMs).toBe(900);
  });

  it('AC-1: the cooldown starts at the act and is 7000 ms in phase 2 (10000 x 0.7)', () => {
    const brain = makeBrain();
    const input = makeInput({ aimX: 1, aimY: 0 });
    advance(brain, input, 0, 900); // act at 900
    expect(brain.readyAtMs[0]).toBe(900 + 7000);
    const log = advance(brain, input, 901, 8000);
    const telegraphs = log.filter((entry) => entry.event === 'telegraph');
    expect(telegraphs.map((entry) => entry.atMs)).toEqual([900 + 7000]);
  });

  it('AC-1: a stun (hold) on the boss during the telegraph cancels it and starts the cooldown', () => {
    const brain = makeBrain();
    stepBoss(brain, makeInput({ aimX: 1, aimY: 0 }), 0);
    expect(stepBoss(brain, makeInput({ held: true }), 400)).toBe('cancel');
    expect(brain.state).toBe('recover');
    expect(brain.readyAtMs[0]).toBe(400 + 7000);
  });

  it('AC-1: cancelSkill (boss recycle) during the telegraph cancels the wall too', () => {
    const brain = makeBrain();
    stepBoss(brain, makeInput(), 0);
    cancelSkill(brain, 100);
    expect(stepBoss(brain, makeInput(), 101)).toBe('cancel');
  });
});
