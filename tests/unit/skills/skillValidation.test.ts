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
