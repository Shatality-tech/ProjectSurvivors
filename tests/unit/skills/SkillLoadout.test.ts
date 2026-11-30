import { describe, expect, it } from 'vitest';
import type { SkillDef } from '../../../src/data/skills';
import { SkillLoadout } from '../../../src/skills/SkillLoadout';

function newLoadout(added: SkillDef[] = []): SkillLoadout {
  return new SkillLoadout((def) => added.push(def));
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
    loadout.setModifiers(0.5, 0.25);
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
    loadout.setModifiers(0, 0);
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
