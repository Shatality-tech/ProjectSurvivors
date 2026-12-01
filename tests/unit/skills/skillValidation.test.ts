import { describe, expect, it } from 'vitest';
import { skillDataProblems, type SkillShape } from '../../../src/skills/rules/skillValidation';
import { SKILLS } from '../../../src/data/skills';
import type { SkillTags } from '../../../src/skills/rules/skillTypes';

const FIRE_BOLT_TAGS: SkillTags = { damageType: 'magic', element: 'fire', families: ['bolt'] };

/** A sound skill with the given overrides. */
function skill(id: string, overrides: Partial<SkillShape> = {}): SkillShape {
  return { id, tags: FIRE_BOLT_TAGS, requires: [], evolution: null, ...overrides };
}

describe('skillDataProblems: clean data', () => {
  it('a table with no links has no problems', () => {
    expect(skillDataProblems([skill('a'), skill('b')])).toEqual([]);
  });

  it('valid requires, partner evolution and mutual union have no problems', () => {
    const skills = [
      skill('base', { evolution: { type: 'partner', partner: 'helper', evolvesInto: 'evolved' } }),
      skill('helper', { requires: ['base'] }),
      skill('evolved', { tags: { ...FIRE_BOLT_TAGS, families: ['bolt', 'melee'] } }),
      skill('songA', { evolution: { type: 'union', unionWith: 'songB', evolvesInto: 'lullaby' } }),
      skill('songB', { evolution: { type: 'union', unionWith: 'songA', evolvesInto: 'lullaby' } }),
      skill('lullaby'),
    ];
    expect(skillDataProblems(skills)).toEqual([]);
  });
});

describe('skillDataProblems: ids and tags', () => {
  it('reports a duplicate skill id', () => {
    expect(skillDataProblems([skill('a'), skill('a')])).toContain('a: duplicate skill id');
  });

  it('reports a duplicate family tag', () => {
    const tags: SkillTags = { ...FIRE_BOLT_TAGS, families: ['bolt', 'bolt'] };
    expect(skillDataProblems([skill('a', { tags })])).toEqual(['a: duplicate family tag']);
  });
});

describe('skillDataProblems: requires', () => {
  it('reports an unknown prerequisite', () => {
    expect(skillDataProblems([skill('a', { requires: ['missing'] })])).toEqual([
      'a: requires unknown skill missing',
    ]);
  });

  it('reports a skill that requires itself', () => {
    expect(skillDataProblems([skill('a', { requires: ['a'] })])).toEqual(['a: requires itself']);
  });

  it('reports a duplicate prerequisite', () => {
    const skills = [skill('a', { requires: ['b', 'b'] }), skill('b')];
    expect(skillDataProblems(skills)).toEqual(['a: duplicate entry in requires']);
  });

  it('reports every skill on a requires cycle', () => {
    const skills = [
      skill('a', { requires: ['b'] }),
      skill('b', { requires: ['c'] }),
      skill('c', { requires: ['a'] }),
    ];
    expect(skillDataProblems(skills)).toEqual([
      'a: requires cycle',
      'b: requires cycle',
      'c: requires cycle',
    ]);
  });
});

describe('skillDataProblems: evolution', () => {
  it('reports an unknown partner and an unknown evolved skill', () => {
    const skills = [
      skill('a', { evolution: { type: 'partner', partner: 'nope', evolvesInto: 'gone' } }),
    ];
    expect(skillDataProblems(skills)).toEqual([
      'a: evolution partner nope is unknown',
      'a: evolves into unknown skill gone',
    ]);
  });

  it('reports a skill that is its own partner or evolves into itself', () => {
    const skills = [skill('a', { evolution: { type: 'partner', partner: 'a', evolvesInto: 'a' } })];
    expect(skillDataProblems(skills)).toEqual([
      'a: evolution names itself as partner',
      'a: evolves into itself',
    ]);
  });

  it('reports an evolved skill that drops a tag', () => {
    const evolution = { type: 'partner', partner: 'p', evolvesInto: 'e' } as const;
    const changedElement: SkillTags = { ...FIRE_BOLT_TAGS, element: 'water' };
    const changedType: SkillTags = { ...FIRE_BOLT_TAGS, damageType: 'physical' };
    const droppedFamily: SkillTags = { ...FIRE_BOLT_TAGS, families: [] };
    for (const tags of [changedElement, changedType, droppedFamily]) {
      const skills = [skill('a', { evolution }), skill('p'), skill('e', { tags })];
      expect(skillDataProblems(skills)).toEqual(['a: evolved skill e does not keep its tags']);
    }
  });

  it('reports a union that is not mutual', () => {
    const skills = [
      skill('a', { evolution: { type: 'union', unionWith: 'b', evolvesInto: 'u' } }),
      skill('b'),
      skill('u'),
    ];
    expect(skillDataProblems(skills)).toEqual(['a: union with b is not mutual']);
  });

  it('reports a union whose two halves evolve into different skills', () => {
    const skills = [
      skill('a', { evolution: { type: 'union', unionWith: 'b', evolvesInto: 'u' } }),
      skill('b', { evolution: { type: 'union', unionWith: 'a', evolvesInto: 'v' } }),
      skill('u'),
      skill('v'),
    ];
    expect(skillDataProblems(skills)).toEqual([
      'a: union with b is not mutual',
      'b: union with a is not mutual',
    ]);
  });
});

describe('skillDataProblems: strike data (slice 16)', () => {
  const bashWith = (overrides: Record<string, unknown>) => ({ ...SKILLS.bash, ...overrides });
  const withStatus = (changes: Record<string, unknown>) =>
    bashWith({ statusOnHit: { ...SKILLS.bash.statusOnHit, ...changes } });
  const problemsOf = (def: unknown): string[] =>
    skillDataProblems([def as typeof SKILLS.bash]).filter((problem) => problem.startsWith('bash:'));

  it('AC-1: the real Bash has no problems', () => {
    expect(skillDataProblems([SKILLS.bash])).toEqual([]);
  });

  it('AC-1: a strike skill with area 0 is a problem', () => {
    const def = bashWith({ base: { ...SKILLS.bash.base, area: 0 } });
    expect(problemsOf(def).length).toBeGreaterThan(0);
  });

  it('AC-1: a non-strike skill with area 0 is fine', () => {
    expect(skillDataProblems([SKILLS.fireBolt, SKILLS.magnumBreak])).toEqual([]);
  });

  it('AC-1: a status chance of 0, below 0 or above 100 is a problem; 1 and 100 are fine', () => {
    for (const chancePercent of [0, -5, 100.5, 101]) {
      expect(problemsOf(withStatus({ chancePercent })).length).toBeGreaterThan(0);
    }
    for (const chancePercent of [1, 100]) {
      expect(problemsOf(withStatus({ chancePercent }))).toEqual([]);
    }
  });

  it('AC-1: a status duration of 0 or less is a problem', () => {
    for (const durationMs of [0, -1000]) {
      expect(problemsOf(withStatus({ durationMs })).length).toBeGreaterThan(0);
    }
  });

  it('AC-1: fromLevel must be inside 1..max level (5 for Bash)', () => {
    for (const fromLevel of [0, 6, -1]) {
      expect(problemsOf(withStatus({ fromLevel })).length).toBeGreaterThan(0);
    }
    for (const fromLevel of [1, 3, 5]) {
      expect(problemsOf(withStatus({ fromLevel }))).toEqual([]);
    }
  });

  it('AC-1: a fractional statusOnHit.fromLevel (4.5) is a problem', () => {
    const def = { ...SKILLS.bash, statusOnHit: { ...SKILLS.bash.statusOnHit!, fromLevel: 4.5 } };
    expect(problemsOf(def).length).toBeGreaterThan(0);
  });

  it('AC-1: a skill without statusOnHit (null) has no status problems', () => {
    expect(problemsOf(bashWith({ statusOnHit: null }))).toEqual([]);
  });
});

describe('skillDataProblems: effect data (slice 17)', () => {
  const problemsFor = (def: unknown): string[] =>
    skillDataProblems([def as typeof SKILLS.provoke]).filter((problem) =>
      problem.startsWith(`${(def as { id: string }).id}:`),
    );
  const provokeWith = (overrides: Record<string, unknown>) => ({ ...SKILLS.provoke, ...overrides });
  const endureWith = (overrides: Record<string, unknown>) => ({ ...SKILLS.endure, ...overrides });
  const buffWith = (changes: Record<string, unknown>) =>
    endureWith({ selfBuff: { ...SKILLS.endure.selfBuff, ...changes } });

  it('AC-1: the whole real skill table has no problems', () => {
    expect(skillDataProblems(Object.values(SKILLS))).toEqual([]);
  });

  it('AC-1: Provoke, Endure and the changed Magnum Break pass on their own', () => {
    expect(skillDataProblems([SKILLS.provoke])).toEqual([]);
    expect(skillDataProblems([SKILLS.endure])).toEqual([]);
    expect(skillDataProblems([SKILLS.magnumBreak])).toEqual([]);
  });

  it('AC-1: damage type none with damage above 0 is a problem', () => {
    const def = provokeWith({ base: { ...SKILLS.provoke.base, damage: 5 } });
    expect(problemsFor(def).length).toBeGreaterThan(0);
  });

  it('AC-1: damage type none with a damageAdd upgrade is a problem', () => {
    const def = provokeWith({ upgrades: [{ damageAdd: 3 }, ...SKILLS.provoke.upgrades.slice(1)] });
    expect(problemsFor(def).length).toBeGreaterThan(0);
  });

  it('AC-1: a damage type with damage 0 is a problem', () => {
    const def = {
      ...SKILLS.fireBolt,
      base: { ...SKILLS.fireBolt.base, damage: 0 },
      upgrades: [],
    };
    expect(problemsFor(def).length).toBeGreaterThan(0);
  });

  it('AC-1: a damage type with positive damage and a typeless skill with 0 damage are fine', () => {
    expect(problemsFor(SKILLS.fireBolt)).toEqual([]);
    expect(problemsFor(SKILLS.provoke)).toEqual([]);
  });

  it('AC-1: a buff skill without buff data is a problem', () => {
    expect(problemsFor(endureWith({ selfBuff: null })).length).toBeGreaterThan(0);
  });

  it('AC-1: buff data on a skill that is not a buff is a problem', () => {
    expect(problemsFor(provokeWith({ selfBuff: SKILLS.endure.selfBuff })).length).toBeGreaterThan(
      0,
    );
  });

  it('AC-1: a skill with both statusOnHit and selfBuff is a problem', () => {
    const def = endureWith({ statusOnHit: SKILLS.provoke.statusOnHit });
    expect(problemsFor(def).length).toBeGreaterThan(0);
  });

  it('AC-1: buff duration must be above 0', () => {
    for (const durationMs of [0, -1]) {
      expect(problemsFor(buffWith({ durationMs })).length).toBeGreaterThan(0);
    }
  });

  it('AC-1: the contact damage cut must be in (0, 1]', () => {
    for (const contactDamageCut of [0, -0.1, 1.01]) {
      expect(problemsFor(buffWith({ contactDamageCut })).length).toBeGreaterThan(0);
    }
    expect(problemsFor(buffWith({ contactDamageCut: 1 }))).toEqual([]);
    expect(problemsFor(buffWith({ contactDamageCut: 0.01 }))).toEqual([]);
  });

  it('AC-1: invulnerabilityAddMs must be 0 or more', () => {
    expect(problemsFor(buffWith({ invulnerabilityAddMs: -1 })).length).toBeGreaterThan(0);
    expect(problemsFor(buffWith({ invulnerabilityAddMs: 0 }))).toEqual([]);
  });

  it('AC-1: invulnerabilityFromLevel must be in 1..max level (5 for Endure)', () => {
    for (const invulnerabilityFromLevel of [0, 6, -1]) {
      expect(problemsFor(buffWith({ invulnerabilityFromLevel })).length).toBeGreaterThan(0);
    }
    for (const invulnerabilityFromLevel of [1, 3, 5]) {
      expect(problemsFor(buffWith({ invulnerabilityFromLevel }))).toEqual([]);
    }
  });

  it('AC-1: statusOnHit strength below 0 is a problem; 0 is fine', () => {
    const withStrength = (strength: number) =>
      provokeWith({ statusOnHit: { ...SKILLS.provoke.statusOnHit, strength } });
    expect(problemsFor(withStrength(-0.1)).length).toBeGreaterThan(0);
    expect(problemsFor(withStrength(0))).toEqual([]);
  });

  it('AC-1: a knockback below 0 (or not a finite number) is a problem; 0 and 40 are fine', () => {
    const withKnockback = (knockbackPx: number) => ({ ...SKILLS.magnumBreak, knockbackPx });
    for (const bad of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(problemsFor(withKnockback(bad)).length, `knockback ${bad}`).toBeGreaterThan(0);
    }
    expect(problemsFor(withKnockback(0))).toEqual([]);
    expect(problemsFor(withKnockback(40))).toEqual([]);
  });

  it('AC-1: effectDurationAdd or effectStrengthAdd on a skill with no status or buff is a problem', () => {
    const upgrades = [{ effectDurationAdd: 500 }];
    expect(problemsFor({ ...SKILLS.fireBolt, upgrades }).length).toBeGreaterThan(0);
    const strengthUpgrades = [{ effectStrengthAdd: 0.1 }];
    expect(problemsFor({ ...SKILLS.fireBolt, upgrades: strengthUpgrades }).length).toBeGreaterThan(
      0,
    );
  });

  it('AC-1: effect adds on a skill that has a status or a self buff are fine', () => {
    expect(problemsFor(SKILLS.provoke)).toEqual([]);
    expect(problemsFor(SKILLS.endure)).toEqual([]);
  });

  it('AC-2: a timed bonus needs a bonus above 0 and a cooldown fraction strictly between 0 and 1', () => {
    const withBonus = (changes: Record<string, unknown>) => ({
      ...SKILLS.magnumBreak,
      timedBonus: { ...SKILLS.magnumBreak.timedBonus, ...changes },
    });
    for (const bonus of [0, -0.2]) {
      expect(problemsFor(withBonus({ bonus })).length).toBeGreaterThan(0);
    }
    for (const cooldownFraction of [0, 1, 1.5, -0.5]) {
      expect(problemsFor(withBonus({ cooldownFraction })).length).toBeGreaterThan(0);
    }
    expect(problemsFor(withBonus({ cooldownFraction: 0.99 }))).toEqual([]);
  });

  it('AC-2: at most one skill in the table has a timed bonus', () => {
    const second = { ...SKILLS.bash, timedBonus: SKILLS.magnumBreak.timedBonus };
    const problems = skillDataProblems([SKILLS.magnumBreak, second]);
    expect(problems.length).toBeGreaterThan(0);
    expect(skillDataProblems([SKILLS.magnumBreak, SKILLS.bash])).toEqual([]);
  });
});

describe('Regression (slice 17 review): buff cut over all levels', () => {
  /** Endure with four upgrades (so the invulnerability level stays valid) whose strength adds are `adds`. */
  const endureWithAdds = (adds: number[]) => ({
    ...SKILLS.endure,
    upgrades: [0, 1, 2, 3].map((index) =>
      adds[index] === undefined ? {} : { effectStrengthAdd: adds[index] },
    ),
  });
  const problemsOf = (def: unknown): string[] =>
    skillDataProblems([def as typeof SKILLS.endure]).filter((problem) =>
      problem.startsWith('endure:'),
    );

  it('AC-1: a buff whose cut at max level passes 1 (0.5 + 0.6) is a problem', () => {
    expect(problemsOf(endureWithAdds([0.6])).length).toBeGreaterThan(0);
  });

  it('AC-1: a buff whose cut at max level drops to 0 or below (0.5 - 0.5, 0.5 - 0.7) is a problem', () => {
    expect(problemsOf(endureWithAdds([-0.5])).length).toBeGreaterThan(0);
    expect(problemsOf(endureWithAdds([-0.7])).length).toBeGreaterThan(0);
  });

  it('AC-1: the adds of every upgrade count together (0.2 + 0.2 + 0.2 passes 1)', () => {
    expect(problemsOf(endureWithAdds([0.2, 0.2, 0.2])).length).toBeGreaterThan(0);
  });

  it('AC-1: a cut that ends exactly at 1, and a cut that stays inside (0, 1], are fine', () => {
    expect(problemsOf(endureWithAdds([0.5]))).toEqual([]);
    expect(problemsOf(endureWithAdds([0.25]))).toEqual([]);
    expect(problemsOf(endureWithAdds([-0.25]))).toEqual([]);
    expect(problemsOf(SKILLS.endure)).toEqual([]);
  });
});
