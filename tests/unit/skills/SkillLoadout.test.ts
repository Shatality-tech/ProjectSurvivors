import { describe, expect, it } from 'vitest';
import type { SkillDef } from '../../../src/data/skills';
import { SkillLoadout } from '../../../src/skills/SkillLoadout';
import type { StatModifier } from '../../../src/skills/rules/skillStats';

function newLoadout(added: SkillDef[] = []): SkillLoadout {
  return new SkillLoadout((def) => added.push(def));
}

/** Might and Haste as stat modifiers for every skill (fractions, as PassiveSystem passes them). */
function mightAndHaste(damageBonus: number, cooldownReduction: number): StatModifier[] {
  return [
    { stat: 'damage', filter: {}, add: 0, bonus: damageBonus },
    { stat: 'cooldownMs', filter: {}, add: 0, bonus: -cooldownReduction },
  ];
}

describe('SkillLoadout', () => {
  it('starts empty; addSkill takes a skill at level 1 with its base stats', () => {
    const loadout = newLoadout();
    expect(loadout.skills).toHaveLength(0);
    loadout.addSkill('fireBolt');
    expect(loadout.levelOf('fireBolt')).toBe(1);
    expect(loadout.require('fireBolt').stats).toEqual({
      damage: 10,
      cooldownMs: 800,
      count: 1,
      pierce: 1,
      speed: 400,
      range: 400,
      area: 0,
    });
  });

  it('reports each added skill to the callback, in the order taken', () => {
    const added: SkillDef[] = [];
    const loadout = newLoadout(added);
    loadout.addSkill('fireBolt');
    loadout.addSkill('sight');
    expect(added.map((def) => def.id)).toEqual(['fireBolt', 'sight']);
    expect(loadout.skills.map((skill) => skill.def.id)).toEqual(['fireBolt', 'sight']);
  });

  it('throws when a skill is added twice', () => {
    const loadout = newLoadout();
    loadout.addSkill('fireBolt');
    expect(() => loadout.addSkill('fireBolt')).toThrow('Skill already owned: fireBolt');
  });

  it('setLevel changes level and stats; throws for an unowned skill or a bad level', () => {
    const loadout = newLoadout();
    loadout.addSkill('fireBolt');
    loadout.setLevel('fireBolt', 2);
    expect(loadout.levelOf('fireBolt')).toBe(2);
    expect(loadout.require('fireBolt').stats.count).toBe(2);
    expect(() => loadout.setLevel('sight', 2)).toThrow('Skill not owned: sight');
    expect(() => loadout.setLevel('fireBolt', 6)).toThrow(RangeError);
  });

  it('modifiers apply to owned skills and to skills taken later, cooldown included', () => {
    const loadout = newLoadout();
    loadout.addSkill('fireBolt');
    loadout.setModifiers(mightAndHaste(0.5, 0.25));
    expect(loadout.require('fireBolt').stats.damage).toBe(15);
    expect(loadout.require('fireBolt').stats.cooldownMs).toBe(600);
    const cooldown = loadout.require('fireBolt').cooldown;
    cooldown.tryFire(0);
    expect(cooldown.isReady(599)).toBe(false);
    expect(cooldown.isReady(600)).toBe(true);
    loadout.addSkill('magnumBreak');
    expect(loadout.require('magnumBreak').stats.damage).toBe(18);
    expect(loadout.require('magnumBreak').stats.cooldownMs).toBe(1500);
    // Level stats stay unmodified, so removing the modifiers restores them.
    loadout.setModifiers(mightAndHaste(0, 0));
    expect(loadout.require('fireBolt').stats.damage).toBe(10);
  });

  it('levelOf is 0 and find is null for skills not owned', () => {
    const loadout = newLoadout();
    expect(loadout.levelOf('magnumBreak')).toBe(0);
    expect(loadout.find('magnumBreak')).toBeNull();
  });

  it('ownedLevels and describe list owned skills only', () => {
    const loadout = newLoadout();
    loadout.addSkill('fireBolt');
    loadout.addSkill('sight');
    loadout.setLevel('sight', 3);
    expect(loadout.ownedLevels()).toEqual({ fireBolt: 1, sight: 3 });
    expect(loadout.describe().map((skill) => [skill.id, skill.level])).toEqual([
      ['fireBolt', 1],
      ['sight', 3],
    ]);
  });
});

describe('SkillLoadout: modifiers and pool limits (phase 9)', () => {
  const extraBlade: StatModifier[] = [
    { stat: 'count', filter: { kind: 'orbit' }, add: 1, bonus: 0 },
  ];

  it('modifiers apply only to the skills their filter matches', () => {
    const loadout = newLoadout();
    loadout.addSkill('fireBolt');
    loadout.addSkill('magnumBreak');
    loadout.setModifiers([
      { stat: 'damage', filter: { damageType: 'physical' }, add: 0, bonus: 0.5 },
    ]);
    expect(loadout.require('fireBolt').stats.damage).toBe(10);
    expect(loadout.require('magnumBreak').stats.damage).toBe(18);
  });

  it('a modifier that would pass the blade pool throws at pick time and changes nothing', () => {
    const loadout = newLoadout();
    loadout.addSkill('sight');
    loadout.setLevel('sight', 4);
    expect(loadout.require('sight').stats.count).toBe(3);
    expect(() => loadout.setModifiers(extraBlade)).toThrow(RangeError);
    expect(loadout.require('sight').stats.count).toBe(3);
    // The rejected modifiers are not kept for skills taken later.
    loadout.addSkill('fireBolt');
    expect(loadout.require('fireBolt').stats.count).toBe(1);
  });

  it('a modifier that would pass the blade pool at a higher level is rejected up front', () => {
    const loadout = newLoadout();
    loadout.addSkill('sight');
    expect(() => loadout.setModifiers(extraBlade)).toThrow(RangeError);
    loadout.setLevel('sight', 4);
    expect(loadout.require('sight').stats.count).toBe(3);
  });
});

describe('SkillLoadout: review fixes (phase 9 K5)', () => {
  it('setModifiers rejects a modifier that breaks a skill not owned yet, and keeps nothing', () => {
    const loadout = newLoadout();
    loadout.addSkill('fireBolt');
    const tooManyBlades: StatModifier[] = [
      { stat: 'count', filter: { kind: 'orbit' }, add: 8, bonus: 0 },
    ];
    expect(() => loadout.setModifiers(tooManyBlades)).toThrow(RangeError);
    loadout.addSkill('sight');
    expect(loadout.require('sight').stats.count).toBe(1);
  });

  it('a flat cooldown modifier that would reach 0 ms leaves level and stats consistent', () => {
    const loadout = newLoadout();
    loadout.addSkill('sight');
    loadout.setModifiers([{ stat: 'cooldownMs', filter: { kind: 'orbit' }, add: -500, bonus: 0 }]);
    loadout.setLevel('sight', 3);
    expect(loadout.levelOf('sight')).toBe(3);
    expect(loadout.require('sight').stats.cooldownMs).toBe(125);
  });
});

describe('SkillLoadout: kind room (phase 9 K6)', () => {
  it('hasRoomFor is true for owned skills (level-ups) and for kinds with room', () => {
    const loadout = newLoadout();
    expect(loadout.hasRoomFor('sight')).toBe(true);
    loadout.addSkill('sight');
    expect(loadout.hasRoomFor('sight')).toBe(true);
    expect(loadout.hasRoomFor('magnumBreak')).toBe(true);
  });
});

describe('SkillLoadout: projectile pierce limits (phase 9 review)', () => {
  it('a modifier that raises projectile pierce past MAX_PIERCE is rejected (hit list size)', () => {
    const loadout = newLoadout();
    loadout.addSkill('fireBolt');
    const morePierce: StatModifier[] = [
      { stat: 'pierce', filter: { family: 'bolt' }, add: 10, bonus: 0 },
    ];
    expect(() => loadout.setModifiers(morePierce)).toThrow(RangeError);
    expect(loadout.require('fireBolt').stats.pierce).toBe(1);
  });

  it('a modifier that drops projectile pierce below 1 is rejected (0 would still hit once)', () => {
    const loadout = newLoadout();
    loadout.addSkill('fireBolt');
    const lessPierce: StatModifier[] = [
      { stat: 'pierce', filter: { kind: 'projectile' }, add: 0, bonus: -0.5 },
    ];
    expect(() => loadout.setModifiers(lessPierce)).toThrow(RangeError);
  });
});

describe('SkillLoadout: effect values (slice 17)', () => {
  it('AC-1: Provoke reports its vulnerable duration and strength per level', () => {
    const loadout = newLoadout();
    loadout.addSkill('provoke');
    expect(loadout.require('provoke').effect).toEqual({ durationMs: 3000, strength: 0.15 });
    loadout.setLevel('provoke', 3);
    expect(loadout.require('provoke').effect.strength).toBeCloseTo(0.2, 9);
    expect(loadout.require('provoke').effect.durationMs).toBe(3000);
    loadout.setLevel('provoke', 5);
    expect(loadout.require('provoke').effect.strength).toBeCloseTo(0.25, 9);
    expect(loadout.require('provoke').effect.durationMs).toBe(4000);
  });

  it('AC-1: Endure reports its buff duration and cut per level', () => {
    const loadout = newLoadout();
    loadout.addSkill('endure');
    expect(loadout.require('endure').effect).toEqual({ durationMs: 2000, strength: 0.5 });
    loadout.setLevel('endure', 2);
    expect(loadout.require('endure').effect.durationMs).toBe(3000);
    loadout.setLevel('endure', 4);
    expect(loadout.require('endure').effect.durationMs).toBe(4000);
  });

  it('AC-2: a status below its fromLevel reports 0 (Magnum Break L1 to L4), from it the real values', () => {
    const loadout = newLoadout();
    loadout.addSkill('magnumBreak');
    for (const level of [1, 2, 3, 4]) {
      loadout.setLevel('magnumBreak', level);
      expect(loadout.require('magnumBreak').effect, `L${level}`).toEqual({
        durationMs: 0,
        strength: 0,
      });
    }
    loadout.setLevel('magnumBreak', 5);
    expect(loadout.require('magnumBreak').effect).toEqual({ durationMs: 3000, strength: 2 });
  });

  it('AC-1: a skill with neither a status nor a buff reports 0', () => {
    const loadout = newLoadout();
    loadout.addSkill('fireBolt');
    expect(loadout.require('fireBolt').effect).toEqual({ durationMs: 0, strength: 0 });
  });

  it('AC-1: describe() carries effectDurationMs and effectStrength', () => {
    const loadout = newLoadout();
    loadout.addSkill('bash');
    loadout.addSkill('provoke');
    loadout.addSkill('endure');
    const byId = Object.fromEntries(loadout.describe().map((skill) => [skill.id, skill]));
    expect(byId.bash).toMatchObject({ effectDurationMs: 0, effectStrength: 0 });
    expect(byId.provoke).toMatchObject({ effectDurationMs: 3000 });
    expect(byId.provoke!.effectStrength).toBeCloseTo(0.15, 9);
    expect(byId.endure).toMatchObject({ effectDurationMs: 2000, effectStrength: 0.5 });
  });

  it('AC-1: Bash Fatal Blow reports 1000 ms from L5 only', () => {
    const loadout = newLoadout();
    loadout.addSkill('bash');
    loadout.setLevel('bash', 4);
    expect(loadout.require('bash').effect.durationMs).toBe(0);
    loadout.setLevel('bash', 5);
    expect(loadout.require('bash').effect.durationMs).toBe(1000);
  });
});

describe('SkillLoadout: level-change callback (slice 17)', () => {
  it('AC-4: runs after setLevel with the skill at its new level, and not on addSkill', () => {
    const seen: { id: string; level: number }[] = [];
    const loadout = new SkillLoadout(
      () => undefined,
      (skill) => seen.push({ id: skill.def.id, level: skill.level }),
    );
    loadout.addSkill('endure');
    expect(seen).toEqual([]);
    loadout.setLevel('endure', 3);
    expect(seen).toEqual([{ id: 'endure', level: 3 }]);
  });

  it('AC-4: the constructor callback is optional (existing calls stay valid)', () => {
    const loadout = new SkillLoadout(() => undefined);
    loadout.addSkill('endure');
    expect(() => loadout.setLevel('endure', 2)).not.toThrow();
  });
});

describe('SkillLoadout: timed bonus swap (slice 17, Magnum Break fire bonus)', () => {
  it('AC-2: boosting gives physical skills +20% damage and leaves magic skills and cooldowns alone', () => {
    const loadout = newLoadout();
    loadout.addSkill('bash');
    loadout.addSkill('fireBolt');
    loadout.addSkill('magnumBreak');
    const bashCooldown = loadout.require('bash').stats.cooldownMs;
    expect(loadout.require('bash').stats.damage).toBeCloseTo(20, 9);
    loadout.setBoosted(true);
    expect(loadout.require('bash').stats.damage).toBeCloseTo(24, 9);
    expect(loadout.require('bash').stats.cooldownMs).toBe(bashCooldown);
    expect(loadout.require('fireBolt').stats.damage).toBe(10);
    loadout.setBoosted(false);
    expect(loadout.require('bash').stats.damage).toBeCloseTo(20, 9);
  });

  it('AC-2: boosting changes no cooldown gate (the bonus is damage only)', () => {
    const loadout = newLoadout();
    loadout.addSkill('bash');
    loadout.addSkill('magnumBreak');
    const bash = loadout.require('bash');
    bash.cooldown.tryFire(0);
    loadout.setBoosted(true);
    expect(bash.cooldown.isReady(999)).toBe(false);
    expect(bash.cooldown.isReady(1000)).toBe(true);
    loadout.setBoosted(false);
    expect(bash.cooldown.readyAtMs()).toBe(1000);
  });

  it('AC-2: plainStats and boostedStats are kept; stats points at the one that is on', () => {
    const loadout = newLoadout();
    loadout.addSkill('bash');
    loadout.addSkill('magnumBreak');
    const bash = loadout.require('bash');
    expect(bash.plainStats.damage).toBeCloseTo(20, 9);
    expect(bash.boostedStats.damage).toBeCloseTo(24, 9);
    expect(bash.stats).toBe(bash.plainStats);
    loadout.setBoosted(true);
    expect(bash.stats).toBe(bash.boostedStats);
    loadout.setBoosted(false);
    expect(bash.stats).toBe(bash.plainStats);
  });

  it('AC-2: without the skill that grants the bonus, boosted stats equal plain stats', () => {
    const loadout = newLoadout();
    loadout.addSkill('bash');
    const bash = loadout.require('bash');
    expect(bash.boostedStats).toEqual(bash.plainStats);
    loadout.setBoosted(true);
    expect(bash.stats.damage).toBeCloseTo(20, 9);
  });

  it('AC-2: setBoosted twice in a row is harmless', () => {
    const loadout = newLoadout();
    loadout.addSkill('bash');
    loadout.addSkill('magnumBreak');
    loadout.setBoosted(true);
    loadout.setBoosted(true);
    expect(loadout.require('bash').stats.damage).toBeCloseTo(24, 9);
    loadout.setBoosted(false);
    loadout.setBoosted(false);
    expect(loadout.require('bash').stats.damage).toBeCloseTo(20, 9);
  });

  it('AC-2: levelling a skill while boosted keeps it boosted at the new level (26 x 1.2)', () => {
    const loadout = newLoadout();
    loadout.addSkill('bash');
    loadout.addSkill('magnumBreak');
    loadout.setBoosted(true);
    loadout.setLevel('bash', 2);
    expect(loadout.require('bash').stats.damage).toBeCloseTo(31.2, 9);
    loadout.setBoosted(false);
    expect(loadout.require('bash').stats.damage).toBeCloseTo(26, 9);
  });

  it('AC-2: taking a skill while boosted gives it the boosted stats too', () => {
    const loadout = newLoadout();
    loadout.addSkill('magnumBreak');
    loadout.setBoosted(true);
    loadout.addSkill('bash');
    expect(loadout.require('bash').stats.damage).toBeCloseTo(24, 9);
    loadout.setBoosted(false);
    expect(loadout.require('bash').stats.damage).toBeCloseTo(20, 9);
  });

  it('AC-2: new passive modifiers while boosted are added to the bonus (Might +0.5: 20 x 1.7 boosted, 30 plain)', () => {
    const loadout = newLoadout();
    loadout.addSkill('bash');
    loadout.addSkill('magnumBreak');
    loadout.setBoosted(true);
    loadout.setModifiers([{ stat: 'damage', filter: {}, add: 0, bonus: 0.5 }]);
    expect(loadout.require('bash').stats.damage).toBeCloseTo(34, 9);
    loadout.setBoosted(false);
    expect(loadout.require('bash').stats.damage).toBeCloseTo(30, 9);
  });

  it('AC-5: the fire bonus adds up with Might L2 and Sword Mastery L3 (20 x (1 + 0.24 + 0.20 + 0.20) = 32.8)', () => {
    const loadout = newLoadout();
    loadout.addSkill('bash');
    loadout.addSkill('magnumBreak');
    loadout.setModifiers([
      { stat: 'damage', filter: {}, add: 0, bonus: 0.2 },
      { stat: 'cooldownMs', filter: {}, add: 0, bonus: 0 },
      { stat: 'damage', filter: { family: 'melee' }, add: 0, bonus: 0.24 },
    ]);
    loadout.setBoosted(true);
    expect(loadout.require('bash').stats.damage).toBeCloseTo(32.8, 9);
  });

  it('AC-2: Haste shortens the cooldown of the granting skill but the damage swap still works', () => {
    const loadout = newLoadout();
    loadout.addSkill('bash');
    loadout.addSkill('magnumBreak');
    loadout.setModifiers([{ stat: 'cooldownMs', filter: {}, add: 0, bonus: -0.4 }]);
    loadout.setBoosted(true);
    expect(loadout.require('magnumBreak').stats.cooldownMs).toBeCloseTo(1200, 9);
    expect(loadout.require('bash').stats.damage).toBeCloseTo(24, 9);
  });
});

describe('SkillLoadout: the granting skill is never boosted (slice 17 review regression)', () => {
  // Moved from e2e (2026-12-01): the Knight lost Haste, so a cooldown short enough to land the
  // next Magnum Break inside its own bonus can only be set up here, with a modifier.
  it('Regression (slice 17 review): Magnum Break keeps its plain damage while boosted, even with a -40% cooldown', () => {
    const loadout = newLoadout();
    loadout.addSkill('bash');
    loadout.addSkill('magnumBreak');
    loadout.setLevel('magnumBreak', 4);
    loadout.setModifiers([{ stat: 'cooldownMs', filter: {}, add: 0, bonus: -0.4 }]);
    loadout.setBoosted(true);
    const magnumBreak = loadout.require('magnumBreak');
    // 1600 x 0.6 = 960 ms: shorter than the 1000 ms bonus a level 3 blast started.
    expect(magnumBreak.stats.cooldownMs).toBeCloseTo(960, 9);
    expect(magnumBreak.stats.damage).toBeCloseTo(18, 9);
    expect(magnumBreak.stats).toEqual(magnumBreak.plainStats);
    expect(loadout.require('bash').stats.damage).toBeCloseTo(24, 9);
  });
});
