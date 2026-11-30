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
