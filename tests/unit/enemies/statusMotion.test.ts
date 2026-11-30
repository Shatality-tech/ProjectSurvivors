import { describe, expect, it } from 'vitest';
import { EnemyStatuses } from '../../../src/enemies/rules/EnemyStatuses';
import { motionMode, wanderVelocity } from '../../../src/enemies/rules/statusMotion';
import { application, makeTuning, target } from './helpers/statusTuning';

const tuning = makeTuning();
const make = (): EnemyStatuses => new EnemyStatuses(tuning);

describe('motionMode (rule 2 order)', () => {
  it('AC-3: no status chases', () => {
    expect(motionMode(make(), 0)).toBe('chase');
  });

  it('AC-3: slow, poison, burn, vulnerable and weakened still chase', () => {
    for (const [id, strength] of [
      ['slow', 0.3],
      ['poison', 2],
      ['burn', 2],
      ['vulnerable', 0.2],
      ['weakened', 0.3],
    ] as const) {
      const statuses = make();
      statuses.apply(id, application(3000, strength), target(), 0);
      expect(motionMode(statuses, 10), id).toBe('chase');
    }
  });

  it('AC-1: frozen is held', () => {
    const statuses = make();
    statuses.apply('freeze', application(2000), target(), 0);
    expect(motionMode(statuses, 10)).toBe('held');
    expect(motionMode(statuses, 2000)).toBe('chase');
  });

  it('AC-2: stunned, asleep and rooted are held', () => {
    for (const id of ['stun', 'sleep', 'root'] as const) {
      const statuses = make();
      statuses.apply(id, application(1000), target(), 0);
      expect(motionMode(statuses, 10), id).toBe('held');
      expect(motionMode(statuses, 1000), id).toBe('chase');
    }
  });

  it('AC-3: blind wanders', () => {
    const statuses = make();
    statuses.apply('blind', application(3000), target(), 0);
    expect(motionMode(statuses, 10)).toBe('wander');
    expect(motionMode(statuses, 3000)).toBe('chase');
  });

  it('AC-3: knockback in progress is pushed, then chases again after 150 ms', () => {
    const statuses = make();
    statuses.apply('knockback', application(0, 40, 0, 0), target(), 0);
    expect(motionMode(statuses, 10)).toBe('pushed');
    expect(motionMode(statuses, 149)).toBe('pushed');
    expect(motionMode(statuses, 150)).toBe('chase');
  });

  it('AC-3: a push moves even a frozen, stunned, asleep or rooted enemy (push over immobile)', () => {
    for (const id of ['freeze', 'stun', 'sleep', 'root'] as const) {
      const statuses = make();
      statuses.apply(id, application(5000), target(), 0);
      statuses.apply('knockback', application(0, 40, 0, 0), target(), 100);
      expect(motionMode(statuses, 150), id).toBe('pushed');
      expect(motionMode(statuses, 250), id).toBe('held');
    }
  });

  it('AC-3: a push beats blind; blind resumes after the push', () => {
    const statuses = make();
    statuses.apply('blind', application(3000), target(), 0);
    statuses.apply('knockback', application(0, 40, 0, 0), target(), 100);
    expect(motionMode(statuses, 150)).toBe('pushed');
    expect(motionMode(statuses, 250)).toBe('wander');
  });

  it('AC-3: held beats wander (blind and frozen: velocity 0)', () => {
    const statuses = make();
    statuses.apply('blind', application(3000), target(), 0);
    statuses.apply('stun', application(1000), target(), 0);
    expect(motionMode(statuses, 10)).toBe('held');
    expect(motionMode(statuses, 1000)).toBe('wander');
  });

  it('AC-3: boss-immune statuses leave the boss chasing', () => {
    const statuses = make();
    const boss = target(0, 0, { isBoss: true });
    for (const id of ['freeze', 'root', 'blind', 'sleep'] as const) {
      statuses.apply(id, application(3000), boss, 0);
    }
    expect(motionMode(statuses, 10)).toBe('chase');
  });
});

describe('wanderVelocity', () => {
  const SPEED = 70;
  const out = { x: 0, y: 0 };

  it('AC-3: even life id, player to the left: direction (dy, -dx) = (0, 1), half speed', () => {
    const statuses = make();
    statuses.apply('blind', application(3000), target(100, 0, { lifeId: 2 }), 0);
    wanderVelocity(statuses, 10, SPEED, tuning.blindSpeedFactor, out);
    expect(out.x).toBeCloseTo(0, 9);
    expect(out.y).toBeCloseTo(35, 9);
  });

  it('AC-3: odd life id, player to the left: direction (-dy, dx) = (0, -1)', () => {
    const statuses = make();
    statuses.apply('blind', application(3000), target(100, 0, { lifeId: 3 }), 0);
    wanderVelocity(statuses, 10, SPEED, tuning.blindSpeedFactor, out);
    expect(out.x).toBeCloseTo(0, 9);
    expect(out.y).toBeCloseTo(-35, 9);
  });

  it('AC-3: diagonal chase direction is turned 90 degrees (unit vector, half speed)', () => {
    const statuses = make();
    // Enemy at (30, 40), player at the origin: unit direction to the player (dx, dy) = (-0.6, -0.8).
    statuses.apply('blind', application(3000), target(30, 40, { lifeId: 0 }), 0);
    wanderVelocity(statuses, 10, SPEED, tuning.blindSpeedFactor, out);
    expect(out.x).toBeCloseTo(-0.8 * 35, 9);
    expect(out.y).toBeCloseTo(0.6 * 35, 9);
  });

  it('AC-3: the wander velocity is perpendicular to the player direction, never toward it', () => {
    for (const lifeId of [0, 1]) {
      const statuses = make();
      statuses.apply('blind', application(3000), target(-70, 120, { lifeId }), 0);
      wanderVelocity(statuses, 10, SPEED, tuning.blindSpeedFactor, out);
      const length = Math.hypot(70, 120);
      const towardX = 70 / length;
      const towardY = -120 / length;
      expect(out.x * towardX + out.y * towardY).toBeCloseTo(0, 9);
      expect(Math.hypot(out.x, out.y)).toBeCloseTo(35, 9);
    }
  });

  it('AC-3: blinded exactly on the player wanders along (1, 0), no NaN', () => {
    for (const lifeId of [0, 1]) {
      const statuses = make();
      statuses.apply('blind', application(3000), target(0, 0, { lifeId }), 0);
      wanderVelocity(statuses, 10, SPEED, tuning.blindSpeedFactor, out);
      expect(out.x).toBeCloseTo(35, 9);
      expect(out.y).toBe(0);
    }
  });

  it('AC-3: the direction is fixed at the moment of blinding; a reapply keeps it', () => {
    const statuses = make();
    statuses.apply('blind', application(3000), target(100, 0, { lifeId: 0 }), 0);
    wanderVelocity(statuses, 10, SPEED, tuning.blindSpeedFactor, out);
    const firstY = out.y;
    statuses.apply('blind', application(3000), target(0, 100, { lifeId: 0 }), 500);
    wanderVelocity(statuses, 600, SPEED, tuning.blindSpeedFactor, out);
    expect(out.x).toBeCloseTo(0, 9);
    expect(out.y).toBeCloseTo(firstY, 9);
  });

  it('AC-3: slow multiplies the wander speed (0.7 of half speed)', () => {
    const statuses = make();
    statuses.apply('blind', application(3000), target(100, 0, { lifeId: 0 }), 0);
    statuses.apply('slow', application(3000, 0.3), target(100, 0, { lifeId: 0 }), 0);
    wanderVelocity(statuses, 10, SPEED, tuning.blindSpeedFactor, out);
    expect(out.y).toBeCloseTo(70 * 0.5 * 0.7, 9);
  });

  it('AC-3: slow never changes the push velocity', () => {
    const statuses = make();
    statuses.apply('slow', application(3000, 0.9), target(100, 0), 0);
    statuses.apply('knockback', application(0, 40, 0, 0), target(100, 0), 0);
    expect(statuses.pushVelocityX).toBeCloseTo(40 / 0.15, 6);
  });
});
