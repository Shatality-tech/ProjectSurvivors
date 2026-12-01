import { describe, expect, it } from 'vitest';
import { evolutionDataProblems } from '../../../src/progression/rules/evolutionValidation';
import type { EvolutionRecipe } from '../../../src/progression/rules/evolution';

// Slice 19 AC-2: every data rule that makes evolutions invalid, with made-up data.

type Kind = 'skill' | 'passive';
const entry = (id: string, kind: Kind) => ({ id, kind });

interface ClassShape {
  id: string;
  entries: { id: string; kind: Kind }[];
  recipes: EvolutionRecipe[];
}

/** A sound class: skills a, b; passives p, q; recipe a + p -> skill evoSkill. */
function soundClass(overrides: Partial<ClassShape> = {}): ClassShape {
  return {
    id: 'hero',
    entries: [
      entry('a', 'skill'),
      entry('b', 'skill'),
      entry('p', 'passive'),
      entry('q', 'passive'),
    ],
    recipes: [{ base: 'a', partner: 'p', evolvesInto: 'evoSkill', union: false }],
    ...overrides,
  };
}

const EVOLUTIONS = [
  entry('evoSkill', 'skill'),
  entry('evoPassive', 'passive'),
  entry('evoOther', 'skill'),
];

const withRecipe = (recipe: EvolutionRecipe): ClassShape => soundClass({ recipes: [recipe] });
const recipe = (
  base: string,
  partner: string,
  evolvesInto: string,
  union = false,
): EvolutionRecipe => ({ base, partner, evolvesInto, union });
const problemsOf = (...classes: ClassShape[]): string[] =>
  evolutionDataProblems(classes, EVOLUTIONS);

describe('evolutionDataProblems', () => {
  it('AC-2: sound data has no problems (skill + passive -> skill)', () => {
    expect(problemsOf(soundClass())).toEqual([]);
  });

  it('AC-2: a class with no recipes has no problems', () => {
    expect(problemsOf(soundClass({ recipes: [] }))).toEqual([]);
  });

  it('AC-2: passive + passive -> passive is valid', () => {
    expect(problemsOf(withRecipe(recipe('p', 'q', 'evoPassive')))).toEqual([]);
  });

  it('AC-2: skill + skill -> skill is valid (not a union)', () => {
    expect(problemsOf(withRecipe(recipe('a', 'b', 'evoSkill')))).toEqual([]);
  });

  it('AC-2: a union of two skills into a skill is valid', () => {
    expect(problemsOf(withRecipe(recipe('a', 'b', 'evoSkill', true)))).toEqual([]);
  });

  it('AC-2: an unknown base is a problem', () => {
    const problems = problemsOf(withRecipe(recipe('nope', 'p', 'evoSkill')));
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.join('\n')).toContain('nope');
  });

  it('AC-2: an unknown partner is a problem', () => {
    const problems = problemsOf(withRecipe(recipe('a', 'ghost', 'evoSkill')));
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.join('\n')).toContain('ghost');
  });

  it('AC-2: an entry of another class (not in this class pool or passives) is a problem', () => {
    const other = soundClass({ id: 'other', entries: [entry('z', 'skill')], recipes: [] });
    const hero = withRecipe(recipe('z', 'p', 'evoSkill'));
    expect(problemsOf(hero, other).length).toBeGreaterThan(0);
  });

  it('AC-2: base equal to partner is a problem', () => {
    expect(problemsOf(withRecipe(recipe('a', 'a', 'evoSkill'))).length).toBeGreaterThan(0);
  });

  it('AC-2: the same pair twice in one class is a problem, in either order', () => {
    const same = soundClass({
      recipes: [recipe('a', 'p', 'evoSkill'), recipe('a', 'p', 'evoOther')],
    });
    const swapped = soundClass({
      recipes: [recipe('a', 'b', 'evoSkill'), recipe('b', 'a', 'evoOther')],
    });
    expect(problemsOf(same).length).toBeGreaterThan(0);
    expect(problemsOf(swapped).length).toBeGreaterThan(0);
  });

  it('AC-2: the same pair in two different classes is fine', () => {
    expect(problemsOf(soundClass({ id: 'one' }), soundClass({ id: 'two' }))).toEqual([]);
  });

  it('AC-2: a base can have two recipes with different partners', () => {
    const two = soundClass({
      recipes: [recipe('a', 'p', 'evoSkill'), recipe('a', 'q', 'evoOther')],
    });
    expect(problemsOf(two)).toEqual([]);
  });

  it('AC-2: passive + passive -> skill breaks the type rule', () => {
    expect(problemsOf(withRecipe(recipe('p', 'q', 'evoSkill'))).length).toBeGreaterThan(0);
  });

  it('AC-2: skill + passive -> passive breaks the type rule', () => {
    expect(problemsOf(withRecipe(recipe('a', 'p', 'evoPassive'))).length).toBeGreaterThan(0);
  });

  it('AC-2: skill + skill -> passive breaks the type rule', () => {
    expect(problemsOf(withRecipe(recipe('a', 'b', 'evoPassive'))).length).toBeGreaterThan(0);
  });

  it('AC-2: in skill + passive the skill must be the base (passive as base is a problem)', () => {
    expect(problemsOf(withRecipe(recipe('p', 'a', 'evoSkill'))).length).toBeGreaterThan(0);
  });

  it('AC-2: a union that is not skill + skill is a problem', () => {
    expect(problemsOf(withRecipe(recipe('a', 'p', 'evoSkill', true))).length).toBeGreaterThan(0);
    expect(problemsOf(withRecipe(recipe('p', 'q', 'evoPassive', true))).length).toBeGreaterThan(0);
  });

  it('AC-2: an evolution that does not exist is a problem', () => {
    const problems = problemsOf(withRecipe(recipe('a', 'p', 'missing')));
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.join('\n')).toContain('missing');
  });

  it('AC-2: an evolution that is also an offer-list entry of any class is a problem', () => {
    const leaking = soundClass({ id: 'other', entries: [entry('evoSkill', 'skill')], recipes: [] });
    const problems = problemsOf(soundClass(), leaking);
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.join('\n')).toContain('evoSkill');
  });

  it('AC-2: one message per broken rule (two broken recipes give at least two messages)', () => {
    const two = soundClass({
      recipes: [recipe('a', 'a', 'evoSkill'), recipe('nope', 'p', 'evoSkill')],
    });
    expect(problemsOf(two).length).toBeGreaterThanOrEqual(2);
  });
});
