import { describe, expect, it } from 'vitest';
import { EnemyStatuses } from '../../../src/enemies/rules/EnemyStatuses';
import {
  STATUS_IDS,
  type StatusId,
  type StatusTuning,
} from '../../../src/enemies/rules/statusTypes';
import { application, makeTuning, target } from './helpers/statusTuning';

const tuning: StatusTuning = makeTuning();
const make = (): EnemyStatuses => new EnemyStatuses(tuning);

function activeIds(statuses: EnemyStatuses, nowMs: number): StatusId[] {
  const out: StatusId[] = [];
  statuses.appendActiveIds(nowMs, out);
  return out;
}

describe('STATUS_IDS', () => {
  it('AC-5: lists the 11 statuses in spec table order', () => {
    expect(STATUS_IDS).toEqual([
      'knockback',
      'slow',
      'root',
      'freeze',
      'stun',
      'poison',
      'burn',
      'blind',
      'vulnerable',
      'weakened',
      'sleep',
    ]);
  });
});

describe('duration: each status ends exactly at apply time + duration', () => {
  const timed: { id: StatusId; durationMs: number; strength: number }[] = [
    { id: 'slow', durationMs: 2000, strength: 0.3 },
    { id: 'root', durationMs: 2000, strength: 0 },
    { id: 'freeze', durationMs: 2000, strength: 0 },
    { id: 'stun', durationMs: 1000, strength: 0 },
    { id: 'poison', durationMs: 3000, strength: 2 },
    { id: 'burn', durationMs: 3000, strength: 2 },
    { id: 'blind', durationMs: 3000, strength: 0 },
    { id: 'vulnerable', durationMs: 3000, strength: 0.2 },
    { id: 'weakened', durationMs: 3000, strength: 0.3 },
    { id: 'sleep', durationMs: 3000, strength: 0 },
  ];
  for (const { id, durationMs, strength } of timed) {
    it(`AC-2: ${id} is inactive before apply, active until apply + ${durationMs} ms, then ends`, () => {
      const statuses = make();
      expect(statuses.isActive(id, 1000)).toBe(false);
      expect(statuses.apply(id, application(durationMs, strength), target(), 1000)).toBe('applied');
      expect(statuses.isActive(id, 1000)).toBe(true);
      expect(statuses.isActive(id, 1000 + durationMs - 1)).toBe(true);
      expect(statuses.isActive(id, 1000 + durationMs)).toBe(false);
    });
  }

  it('AC-2: a fresh object has no status active and every multiplier is 1', () => {
    const statuses = make();
    for (const id of STATUS_IDS) expect(statuses.isActive(id, 0)).toBe(false);
    expect(statuses.damageTakenMultiplier(0)).toBe(1);
    expect(statuses.contactDamageMultiplier(0)).toBe(1);
    expect(statuses.speedMultiplier(0)).toBe(1);
    expect(statuses.blocksContact(0)).toBe(false);
    expect(statuses.holdsPlace(0)).toBe(false);
    expect(statuses.isPushed(0)).toBe(false);
  });
});

describe('contact and place rules', () => {
  it('AC-1: freeze blocks contact and holds the place', () => {
    const statuses = make();
    statuses.apply('freeze', application(2000), target(), 0);
    expect(statuses.blocksContact(100)).toBe(true);
    expect(statuses.holdsPlace(100)).toBe(true);
    expect(statuses.blocksContact(2000)).toBe(false);
    expect(statuses.holdsPlace(2000)).toBe(false);
  });

  it('AC-2: stun and sleep block contact and hold the place', () => {
    for (const id of ['stun', 'sleep'] as const) {
      const statuses = make();
      statuses.apply(id, application(1000), target(), 0);
      expect(statuses.blocksContact(10)).toBe(true);
      expect(statuses.holdsPlace(10)).toBe(true);
    }
  });

  it('AC-2: root holds the place but does NOT block contact damage', () => {
    const statuses = make();
    statuses.apply('root', application(2000), target(), 0);
    expect(statuses.holdsPlace(10)).toBe(true);
    expect(statuses.blocksContact(10)).toBe(false);
  });

  it('AC-2: slow, blind, poison, burn, vulnerable, weakened neither block contact nor hold place', () => {
    const cases: [StatusId, number][] = [
      ['slow', 0.3],
      ['blind', 0],
      ['poison', 2],
      ['burn', 2],
      ['vulnerable', 0.2],
      ['weakened', 0.3],
    ];
    for (const [id, strength] of cases) {
      const statuses = make();
      statuses.apply(id, application(3000, strength), target(), 0);
      expect(statuses.blocksContact(10), id).toBe(false);
      expect(statuses.holdsPlace(10), id).toBe(false);
    }
  });
});

describe('freeze and sleep hits', () => {
  it('AC-2: a frozen enemy survives 2 skill hits and the 3rd ends the freeze', () => {
    const statuses = make();
    statuses.apply('freeze', application(10000), target(), 0);
    statuses.onSkillHit(100);
    expect(statuses.isActive('freeze', 100)).toBe(true);
    statuses.onSkillHit(200);
    expect(statuses.isActive('freeze', 200)).toBe(true);
    statuses.onSkillHit(300);
    expect(statuses.isActive('freeze', 300)).toBe(false);
    expect(statuses.holdsPlace(300)).toBe(false);
  });

  it('AC-2: poison and burn ticks never count as freeze hits (they are not onSkillHit)', () => {
    const statuses = make();
    statuses.apply('freeze', application(10000), target(), 0);
    statuses.apply('poison', application(5000, 2), target(), 0);
    statuses.apply('burn', application(5000, 2), target(), 0);
    let ticks = 0;
    for (let now = 500; now <= 5000; now += 500) {
      while (statuses.takeDueTick('poison', now) > 0) ticks++;
      while (statuses.takeDueTick('burn', now) > 0) ticks++;
    }
    expect(ticks).toBe(20);
    expect(statuses.isActive('freeze', 5000)).toBe(true);
  });

  it('AC-2: reapplying freeze resets the hits left to 3', () => {
    const statuses = make();
    statuses.apply('freeze', application(10000), target(), 0);
    statuses.onSkillHit(10);
    statuses.onSkillHit(20);
    statuses.apply('freeze', application(10000), target(), 30);
    statuses.onSkillHit(40);
    statuses.onSkillHit(50);
    expect(statuses.isActive('freeze', 50)).toBe(true);
    statuses.onSkillHit(60);
    expect(statuses.isActive('freeze', 60)).toBe(false);
  });

  it('AC-2: the first skill hit wakes a sleeping enemy', () => {
    const statuses = make();
    statuses.apply('sleep', application(3000), target(), 0);
    expect(statuses.isActive('sleep', 500)).toBe(true);
    statuses.onSkillHit(500);
    expect(statuses.isActive('sleep', 500)).toBe(false);
    expect(statuses.holdsPlace(500)).toBe(false);
    expect(statuses.blocksContact(500)).toBe(false);
  });

  it('AC-2: a skill hit does not end stun, root, slow or other statuses', () => {
    const statuses = make();
    statuses.apply('stun', application(1000), target(), 0);
    statuses.apply('root', application(2000), target(), 0);
    statuses.apply('slow', application(2000, 0.3), target(), 0);
    statuses.onSkillHit(100);
    statuses.onSkillHit(200);
    statuses.onSkillHit(300);
    expect(statuses.isActive('stun', 300)).toBe(true);
    expect(statuses.isActive('root', 300)).toBe(true);
    expect(statuses.isActive('slow', 300)).toBe(true);
  });

  it('AC-2: onSkillHit on an enemy with no freeze or sleep changes nothing', () => {
    const statuses = make();
    statuses.onSkillHit(100);
    expect(activeIds(statuses, 100)).toEqual([]);
  });

  it('AC-2: a skill hit after the freeze expired does not break a later freeze early', () => {
    const statuses = make();
    statuses.apply('freeze', application(1000), target(), 0);
    statuses.onSkillHit(1500);
    statuses.onSkillHit(1600);
    statuses.onSkillHit(1700);
    statuses.apply('freeze', application(1000), target(), 2000);
    statuses.onSkillHit(2100);
    statuses.onSkillHit(2200);
    expect(statuses.isActive('freeze', 2200)).toBe(true);
  });
});

describe('knockback', () => {
  it('AC-3: 40 px away from the source: velocity is distance / 0.15 s, pointing away', () => {
    const statuses = make();
    expect(statuses.apply('knockback', application(0, 40, 0, 0), target(100, 0), 1000)).toBe(
      'applied',
    );
    expect(statuses.isPushed(1000)).toBe(true);
    expect(statuses.pushVelocityX).toBeCloseTo(40 / 0.15, 6);
    expect(statuses.pushVelocityY).toBeCloseTo(0, 6);
  });

  it('AC-3: the push lasts exactly knockbackPushMs (150 ms)', () => {
    const statuses = make();
    statuses.apply('knockback', application(0, 40, 0, 0), target(100, 0), 1000);
    expect(statuses.isPushed(1149)).toBe(true);
    expect(statuses.isPushed(1150)).toBe(false);
  });

  it('AC-3: direction is a unit vector from the source, in any direction', () => {
    const statuses = make();
    statuses.apply('knockback', application(0, 30, 0, 0), target(3, 4), 0);
    const speed = 30 / 0.15;
    expect(statuses.pushVelocityX).toBeCloseTo(speed * 0.6, 6);
    expect(statuses.pushVelocityY).toBeCloseTo(speed * 0.8, 6);
  });

  it('AC-3: a source below the enemy pushes it up (negative y)', () => {
    const statuses = make();
    statuses.apply('knockback', application(0, 40, 100, 50), target(100, 0), 0);
    expect(statuses.pushVelocityX).toBeCloseTo(0, 6);
    expect(statuses.pushVelocityY).toBeCloseTo(-40 / 0.15, 6);
  });

  it('AC-3: source on the enemy (zero length) pushes along (1, 0), no NaN', () => {
    const statuses = make();
    statuses.apply('knockback', application(0, 40, 100, 0), target(100, 0), 0);
    expect(statuses.pushVelocityX).toBeCloseTo(40 / 0.15, 6);
    expect(statuses.pushVelocityY).toBe(0);
  });

  it('AC-1: a new knockback replaces the current one (new direction and end time)', () => {
    const statuses = make();
    statuses.apply('knockback', application(0, 40, 0, 0), target(100, 0), 0);
    statuses.apply('knockback', application(0, 20, 100, 100), target(100, 0), 100);
    expect(statuses.pushVelocityX).toBeCloseTo(0, 6);
    expect(statuses.pushVelocityY).toBeCloseTo(-20 / 0.15, 6);
    expect(statuses.isPushed(249)).toBe(true);
    expect(statuses.isPushed(250)).toBe(false);
  });

  it('AC-5: boss knockback is a quarter of the distance (40 px becomes 10 px)', () => {
    const statuses = make();
    expect(
      statuses.apply('knockback', application(0, 40, 0, 0), target(100, 0, { isBoss: true }), 0),
    ).toBe('applied');
    expect(statuses.pushVelocityX).toBeCloseTo(10 / 0.15, 6);
  });
});

describe('reapplying (rule 1)', () => {
  it('AC-5: a longer reapply extends to the later end time', () => {
    const statuses = make();
    statuses.apply('stun', application(1000), target(), 0);
    statuses.apply('stun', application(1000), target(), 600);
    expect(statuses.isActive('stun', 1599)).toBe(true);
    expect(statuses.isActive('stun', 1600)).toBe(false);
  });

  it('AC-5: a shorter reapply never shortens the status', () => {
    const statuses = make();
    statuses.apply('root', application(2000), target(), 0);
    statuses.apply('root', application(100), target(), 500);
    expect(statuses.isActive('root', 1999)).toBe(true);
    expect(statuses.isActive('root', 2000)).toBe(false);
  });

  it('AC-5: slow keeps the larger strength (weaker reapply, then stronger reapply)', () => {
    const statuses = make();
    statuses.apply('slow', application(2000, 0.5), target(), 0);
    statuses.apply('slow', application(2000, 0.2), target(), 100);
    expect(statuses.speedMultiplier(200)).toBeCloseTo(0.5, 9);
    statuses.apply('slow', application(2000, 0.7), target(), 200);
    expect(statuses.speedMultiplier(300)).toBeCloseTo(0.3, 9);
  });

  it('AC-5: vulnerable and weakened keep the larger strength', () => {
    const statuses = make();
    statuses.apply('vulnerable', application(3000, 0.4), target(), 0);
    statuses.apply('vulnerable', application(3000, 0.1), target(), 10);
    expect(statuses.damageTakenMultiplier(20)).toBeCloseTo(1.4, 9);
    statuses.apply('weakened', application(3000, 0.5), target(), 0);
    statuses.apply('weakened', application(3000, 0.2), target(), 10);
    expect(statuses.contactDamageMultiplier(20)).toBeCloseTo(0.5, 9);
  });

  it('AC-5: poison keeps the larger damage per tick and its tick schedule', () => {
    const statuses = make();
    statuses.apply('poison', application(3000, 2), target(), 0);
    expect(statuses.takeDueTick('poison', 500)).toBe(2);
    statuses.apply('poison', application(3000, 5), target(), 700);
    expect(statuses.takeDueTick('poison', 999)).toBe(0);
    expect(statuses.takeDueTick('poison', 1000)).toBe(5);
    statuses.apply('poison', application(3000, 1), target(), 1100);
    expect(statuses.takeDueTick('poison', 1500)).toBe(5);
  });

  it('AC-5: reapplying poison extends its end time but never delays or speeds up a tick', () => {
    const statuses = make();
    statuses.apply('poison', application(1000, 2), target(), 0);
    statuses.apply('poison', application(1000, 2), target(), 900);
    let ticks = 0;
    for (let now = 500; now <= 1900; now += 500) {
      while (statuses.takeDueTick('poison', now) > 0) ticks++;
    }
    expect(ticks).toBe(3);
    expect(statuses.takeDueTick('poison', 2000)).toBe(0);
  });

  it('AC-5: every status can be reapplied without changing the others', () => {
    const statuses = make();
    statuses.apply('slow', application(2000, 0.3), target(), 0);
    statuses.apply('burn', application(3000, 2), target(), 0);
    statuses.apply('slow', application(2000, 0.3), target(), 500);
    expect(statuses.isActive('burn', 2999)).toBe(true);
    expect(statuses.isActive('slow', 2499)).toBe(true);
    expect(statuses.isActive('slow', 2500)).toBe(false);
  });
});

describe('boss resistance (rule 5)', () => {
  const immune: StatusId[] = ['root', 'freeze', 'blind', 'sleep'];
  for (const id of immune) {
    it(`AC-5: the boss is immune to ${id}: outcome immune, nothing changes`, () => {
      const statuses = make();
      const outcome = statuses.apply(id, application(2000), target(0, 0, { isBoss: true }), 0);
      expect(outcome).toBe('immune');
      expect(statuses.isActive(id, 10)).toBe(false);
      expect(statuses.holdsPlace(10)).toBe(false);
      expect(statuses.blocksContact(10)).toBe(false);
      expect(activeIds(statuses, 10)).toEqual([]);
    });
  }

  it('AC-5: boss stun lasts half as long', () => {
    const statuses = make();
    expect(statuses.apply('stun', application(1000), target(0, 0, { isBoss: true }), 0)).toBe(
      'applied',
    );
    expect(statuses.isActive('stun', 499)).toBe(true);
    expect(statuses.isActive('stun', 500)).toBe(false);
  });

  it('AC-5: boss slow lasts half as long at full strength', () => {
    const statuses = make();
    statuses.apply('slow', application(2000, 0.3), target(0, 0, { isBoss: true }), 0);
    expect(statuses.isActive('slow', 999)).toBe(true);
    expect(statuses.isActive('slow', 1000)).toBe(false);
    expect(statuses.speedMultiplier(10)).toBeCloseTo(0.7, 9);
  });

  it('AC-5: boss weakened is half as strong (0.3 becomes 0.15) for the full duration', () => {
    const statuses = make();
    statuses.apply('weakened', application(3000, 0.3), target(0, 0, { isBoss: true }), 0);
    expect(statuses.contactDamageMultiplier(10)).toBeCloseTo(0.85, 9);
    expect(statuses.isActive('weakened', 2999)).toBe(true);
    expect(statuses.isActive('weakened', 3000)).toBe(false);
  });

  it('AC-5: boss poison, burn and vulnerable are full', () => {
    const statuses = make();
    const boss = target(0, 0, { isBoss: true });
    statuses.apply('poison', application(3000, 2), boss, 0);
    statuses.apply('burn', application(3000, 2), boss, 0);
    statuses.apply('vulnerable', application(3000, 0.2), boss, 0);
    expect(statuses.takeDueTick('poison', 500)).toBe(2);
    expect(statuses.takeDueTick('burn', 500)).toBe(2);
    expect(statuses.damageTakenMultiplier(10)).toBeCloseTo(1.2, 9);
    expect(statuses.isActive('poison', 2999)).toBe(true);
    expect(statuses.isActive('vulnerable', 2999)).toBe(true);
    expect(statuses.isActive('vulnerable', 3000)).toBe(false);
  });
});

describe('damage multipliers', () => {
  it('AC-4: vulnerable 0.2 multiplies damage taken by 1.2 until it ends', () => {
    const statuses = make();
    statuses.apply('vulnerable', application(3000, 0.2), target(), 0);
    expect(10 * statuses.damageTakenMultiplier(100)).toBeCloseTo(12, 9);
    expect(statuses.damageTakenMultiplier(3000)).toBe(1);
  });

  it('AC-4: vulnerable at its maximum 1 doubles damage', () => {
    const statuses = make();
    statuses.apply('vulnerable', application(1000, 1), target(), 0);
    expect(statuses.damageTakenMultiplier(1)).toBeCloseTo(2, 9);
  });

  it('AC-4: weakened 0.3 turns 8 contact damage into 5.6', () => {
    const statuses = make();
    statuses.apply('weakened', application(3000, 0.3), target(), 0);
    expect(8 * statuses.contactDamageMultiplier(100)).toBeCloseTo(5.6, 9);
    expect(statuses.contactDamageMultiplier(3000)).toBe(1);
  });

  it('AC-4: boss weakened 0.3 turns 30 contact damage into 25.5', () => {
    const statuses = make();
    statuses.apply('weakened', application(3000, 0.3), target(0, 0, { isBoss: true }), 0);
    expect(30 * statuses.contactDamageMultiplier(100)).toBeCloseTo(25.5, 9);
  });

  it('AC-3: slow 0.3 gives a speed multiplier of 0.7 until it ends', () => {
    const statuses = make();
    statuses.apply('slow', application(2000, 0.3), target(), 0);
    expect(statuses.speedMultiplier(100)).toBeCloseTo(0.7, 9);
    expect(statuses.speedMultiplier(2000)).toBe(1);
  });

  it('AC-3: slow at its maximum 0.9 leaves 10 % speed', () => {
    const statuses = make();
    statuses.apply('slow', application(2000, 0.9), target(), 0);
    expect(statuses.speedMultiplier(100)).toBeCloseTo(0.1, 9);
  });
});

describe('poison and burn ticks', () => {
  it('AC-4: poison 2 per tick for 3000 ms gives 6 ticks of 2 at 500, 1000 ... 3000 ms', () => {
    const statuses = make();
    statuses.apply('poison', application(3000, 2), target(), 0);
    expect(statuses.takeDueTick('poison', 499)).toBe(0);
    for (let now = 500; now <= 3000; now += 500) {
      expect(statuses.takeDueTick('poison', now), `tick at ${now}`).toBe(2);
      expect(statuses.takeDueTick('poison', now), `no second tick at ${now}`).toBe(0);
    }
    expect(statuses.takeDueTick('poison', 3500)).toBe(0);
    expect(statuses.takeDueTick('poison', 10000)).toBe(0);
  });

  it('AC-4: the first tick is 500 ms after the apply time, not at the apply time', () => {
    const statuses = make();
    statuses.apply('poison', application(3000, 2), target(), 1000);
    expect(statuses.takeDueTick('poison', 1000)).toBe(0);
    expect(statuses.takeDueTick('poison', 1499)).toBe(0);
    expect(statuses.takeDueTick('poison', 1500)).toBe(2);
  });

  it('AC-4: a long frame returns every due tick, one per call', () => {
    const statuses = make();
    statuses.apply('poison', application(3000, 2), target(), 0);
    let ticks = 0;
    while (statuses.takeDueTick('poison', 1600) > 0) ticks++;
    expect(ticks).toBe(3);
  });

  it('AC-4: a tick whose time lies after the end never fires (sliced end)', () => {
    const statuses = make();
    statuses.apply('poison', application(700, 2), target(), 0);
    let ticks = 0;
    for (let now = 0; now <= 3000; now += 100) {
      while (statuses.takeDueTick('poison', now) > 0) ticks++;
    }
    expect(ticks).toBe(1);
  });

  it('AC-5: poison applied after it ran out starts a fresh schedule from the new apply time', () => {
    const statuses = make();
    statuses.apply('poison', application(1000, 2), target(), 0);
    let ticks = 0;
    for (let now = 0; now <= 1500; now += 100) {
      while (statuses.takeDueTick('poison', now) > 0) ticks++;
    }
    expect(ticks).toBe(2);
    statuses.apply('poison', application(1000, 2), target(), 2000);
    expect(statuses.takeDueTick('poison', 2499)).toBe(0);
    expect(statuses.takeDueTick('poison', 2500)).toBe(2);
  });

  it('AC-4: burn ticks on its own timer, separate from poison', () => {
    const statuses = make();
    statuses.apply('poison', application(3000, 2), target(), 0);
    statuses.apply('burn', application(3000, 3), target(), 200);
    expect(statuses.takeDueTick('burn', 500)).toBe(0);
    expect(statuses.takeDueTick('poison', 500)).toBe(2);
    expect(statuses.takeDueTick('burn', 700)).toBe(3);
    expect(statuses.takeDueTick('poison', 700)).toBe(0);
    expect(statuses.takeDueTick('poison', 1000)).toBe(2);
  });

  it('AC-4: takeDueTick is 0 for an enemy that never had the status', () => {
    const statuses = make();
    expect(statuses.takeDueTick('poison', 5000)).toBe(0);
    expect(statuses.takeDueTick('burn', 5000)).toBe(0);
  });
});

describe('clear (rule 6)', () => {
  it('AC-6: clear ends every status and resets multipliers, push and hits', () => {
    const statuses = make();
    for (const id of STATUS_IDS) {
      statuses.apply(id, application(5000, id === 'knockback' ? 40 : 0.3), target(), 0);
    }
    expect(activeIds(statuses, 10).length).toBeGreaterThan(0);
    statuses.clear();
    expect(activeIds(statuses, 10)).toEqual([]);
    for (const id of STATUS_IDS) expect(statuses.isActive(id, 10), id).toBe(false);
    expect(statuses.isPushed(10)).toBe(false);
    expect(statuses.blocksContact(10)).toBe(false);
    expect(statuses.holdsPlace(10)).toBe(false);
    expect(statuses.damageTakenMultiplier(10)).toBe(1);
    expect(statuses.contactDamageMultiplier(10)).toBe(1);
    expect(statuses.speedMultiplier(10)).toBe(1);
    expect(statuses.takeDueTick('poison', 10000)).toBe(0);
    expect(statuses.takeDueTick('burn', 10000)).toBe(0);
  });

  it('AC-6: after clear a new poison starts a fresh schedule', () => {
    const statuses = make();
    statuses.apply('poison', application(3000, 2), target(), 0);
    statuses.takeDueTick('poison', 500);
    statuses.clear();
    statuses.apply('poison', application(3000, 2), target(), 600);
    expect(statuses.takeDueTick('poison', 1099)).toBe(0);
    expect(statuses.takeDueTick('poison', 1100)).toBe(2);
  });

  it('AC-6: after clear a new freeze has its full 3 hits again', () => {
    const statuses = make();
    statuses.apply('freeze', application(5000), target(), 0);
    statuses.onSkillHit(10);
    statuses.onSkillHit(20);
    statuses.clear();
    statuses.apply('freeze', application(5000), target(), 30);
    statuses.onSkillHit(40);
    statuses.onSkillHit(50);
    expect(statuses.isActive('freeze', 50)).toBe(true);
  });
});

describe('appendActiveIds', () => {
  it('AC-6: lists only active statuses, in STATUS_IDS order', () => {
    const statuses = make();
    statuses.apply('sleep', application(3000), target(), 0);
    statuses.apply('slow', application(500, 0.3), target(), 0);
    statuses.apply('poison', application(3000, 2), target(), 0);
    expect(activeIds(statuses, 100)).toEqual(['slow', 'poison', 'sleep']);
    expect(activeIds(statuses, 600)).toEqual(['poison', 'sleep']);
    expect(activeIds(statuses, 3000)).toEqual([]);
  });

  it('AC-6: knockback shows as active only while pushed', () => {
    const statuses = make();
    statuses.apply('knockback', application(0, 40), target(), 0);
    expect(activeIds(statuses, 100)).toEqual(['knockback']);
    expect(activeIds(statuses, 150)).toEqual([]);
  });

  it('AC-6: appends to the given array without clearing it', () => {
    const statuses = make();
    statuses.apply('root', application(1000), target(), 0);
    const out: StatusId[] = ['stun'];
    statuses.appendActiveIds(10, out);
    expect(out).toEqual(['stun', 'root']);
  });
});
