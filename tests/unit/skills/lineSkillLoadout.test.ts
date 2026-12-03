import { describe, expect, it } from 'vitest';
import type { SkillDef } from '../../../src/data/skills';
import { SkillLoadout } from '../../../src/skills/SkillLoadout';
import type { StatModifier } from '../../../src/skills/rules/skillStats';

// Slice 19b AC-5: a skill evolution takes the base's loadout slot (replaceSkill / canReplace).

function newLoadout(added: SkillDef[] = []): SkillLoadout {
  return new SkillLoadout((def) => added.push(def));
}

/** Bash in slot 0, Pierce in slot 1, as in the AC-5 setup. */
function bashAndSpear(added: SkillDef[] = []): SkillLoadout {
  const loadout = newLoadout(added);
  loadout.addSkill('bash');
  loadout.addSkill('pierce');
  return loadout;
}

describe('SkillLoadout.replaceSkill (slice 19b AC-5)', () => {
  it('AC-5: Sonic Wave takes Bash slot 0; Pierce stays in slot 1; Bash is gone', () => {
    const loadout = bashAndSpear();
    loadout.replaceSkill('bash', 'sonicWave');
    expect(loadout.skills.map((skill) => skill.def.id)).toEqual(['sonicWave', 'pierce']);
    expect(loadout.find('bash')).toBeNull();
    expect(loadout.levelOf('bash')).toBe(0);
  });

  it('AC-5: the evolved skill is level 1 with its own base stats, flagged evolved; others are not', () => {
    const loadout = bashAndSpear();
    loadout.replaceSkill('bash', 'sonicWave');
    const wave = loadout.require('sonicWave');
    expect(wave.level).toBe(1);
    expect(wave.evolved).toBe(true);
    expect(wave.stats.damage).toBe(40);
    expect(wave.stats.cooldownMs).toBe(800);
    expect(wave.stats.range).toBe(260);
    expect(wave.stats.area).toBe(40);
    expect(loadout.require('pierce').evolved).toBe(false);
  });

  it('AC-5: a skill taken with addSkill is not evolved', () => {
    const loadout = newLoadout();
    loadout.addSkill('bash');
    expect(loadout.require('bash').evolved).toBe(false);
  });

  it('AC-5: current modifiers apply: Sword Mastery L5 (+40% melee) gives Sonic Wave 56', () => {
    const loadout = bashAndSpear();
    const swordMastery: StatModifier[] = [
      { stat: 'damage', filter: { family: 'melee' }, add: 0, bonus: 0.4 },
    ];
    loadout.setModifiers(swordMastery);
    loadout.replaceSkill('bash', 'sonicWave');
    expect(loadout.require('sonicWave').stats.damage).toBeCloseTo(56, 9);
    expect(loadout.require('pierce').stats.damage).toBe(7);
  });

  it('AC-5: the swap is reported to the added-skill callback with the evolved def', () => {
    const added: SkillDef[] = [];
    const loadout = bashAndSpear(added);
    loadout.replaceSkill('bash', 'sonicWave');
    expect(added.map((def) => def.id)).toEqual(['bash', 'pierce', 'sonicWave']);
  });

  it('AC-5: replacing a skill that is not owned throws and changes nothing', () => {
    const loadout = bashAndSpear();
    expect(() => loadout.replaceSkill('magnumBreak', 'sonicWave')).toThrow();
    expect(loadout.skills.map((skill) => skill.def.id)).toEqual(['bash', 'pierce']);
  });

  it('AC-5: describe() reports evolved per skill, in slot order', () => {
    const loadout = bashAndSpear();
    loadout.replaceSkill('bash', 'sonicWave');
    const described = loadout.describe();
    expect(described.map((skill) => [skill.id, skill.evolved])).toEqual([
      ['sonicWave', true],
      ['pierce', false],
    ]);
    expect(described[0]!.level).toBe(1);
  });

  it('AC-5: Sonic Wave has no upgrades (max level 1): setLevel(2) is a RangeError', () => {
    const loadout = bashAndSpear();
    loadout.replaceSkill('bash', 'sonicWave');
    expect(() => loadout.setLevel('sonicWave', 2)).toThrow(RangeError);
  });
});

describe('SkillLoadout.canReplace (slice 19b AC-5)', () => {
  it('AC-5: true with the base owned and room for the evolved kind once the base is gone', () => {
    expect(bashAndSpear().canReplace('bash', 'sonicWave')).toBe(true);
  });

  it('AC-5: false when the base is not owned', () => {
    const loadout = newLoadout();
    loadout.addSkill('pierce');
    expect(loadout.canReplace('bash', 'sonicWave')).toBe(false);
  });

  it('AC-5: canReplace changes nothing', () => {
    const loadout = bashAndSpear();
    loadout.canReplace('bash', 'sonicWave');
    expect(loadout.skills.map((skill) => skill.def.id)).toEqual(['bash', 'pierce']);
  });
});

describe('SkillLoadout: evolutions that replace the line skill Pierce (slice 42b AC-5)', () => {
  it('AC-5: Phantom Thrust takes Pierce slot and Pierce is gone; Bash stays in slot 0', () => {
    const loadout = bashAndSpear();
    loadout.replaceSkill('pierce', 'phantomThrust');
    expect(loadout.skills.map((skill) => skill.def.id)).toEqual(['bash', 'phantomThrust']);
    expect(loadout.find('pierce')).toBeNull();
    expect(loadout.require('phantomThrust').stats.damage).toBe(14);
    expect(loadout.require('phantomThrust').stats.count).toBe(3);
  });

  it('AC-5: Clashing Spiral replaces Pierce (a line skill) too', () => {
    const loadout = bashAndSpear();
    expect(loadout.canReplace('pierce', 'clashingSpiral')).toBe(true);
    loadout.replaceSkill('pierce', 'clashingSpiral');
    expect(loadout.skills.map((skill) => skill.def.id)).toEqual(['bash', 'clashingSpiral']);
  });

  it('AC-5: the loadout reports every add and remove so line sequences can be dropped (evolution reported as an add)', () => {
    const added: SkillDef[] = [];
    const loadout = bashAndSpear(added);
    loadout.replaceSkill('pierce', 'phantomThrust');
    expect(added.map((def) => def.id)).toEqual(['bash', 'pierce', 'phantomThrust']);
  });
});
