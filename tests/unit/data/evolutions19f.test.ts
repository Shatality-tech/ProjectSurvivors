import { describe, expect, it } from 'vitest';
import { CHARACTERS, COMPLETE_EVOLUTION_CLASSES } from '../../../src/data/characters';
import { EVOLUTIONS } from '../../../src/data/evolutions';
import { SKILLS } from '../../../src/data/skills';
import { skillDataProblems, type SkillShape } from '../../../src/skills/rules/skillValidation';
import {
  evolutionDataProblems,
  unevolvableEntryProblems,
} from '../../../src/progression/rules/evolutionValidation';

// Slice 19f AC-1 (recipes, "every entry can evolve") and the data of the three evolutions
// (docs/slices/19f-dragon-breath-wind-cutter-storm-blast.md, Numbers and Implementation plan 1).

const kindOf = (id: string): 'skill' | 'passive' => (id in SKILLS ? 'skill' : 'passive');

function realClasses() {
  return Object.values(CHARACTERS).map((character) => ({
    id: character.id,
    entries: [...character.skillPool, ...character.classPassives].map((id) => ({
      id,
      kind: kindOf(id),
    })),
    recipes: [...character.evolutions],
  }));
}

describe('AC-1: Knight recipes (slice 19f)', () => {
  it('AC-1: the Knight has 15 recipes; Dragon Breath, Wind Cutter, Storm Blast come last in knight.md order', () => {
    const recipes = CHARACTERS.knight.evolutions;
    expect(recipes).toHaveLength(15);
    expect(recipes.slice(12)).toEqual([
      { base: 'brandishSpear', partner: 'pecoPecoRide', evolvesInto: 'dragonBreath', union: false },
      { base: 'bowlingBash', partner: 'twoHandQuicken', evolvesInto: 'windCutter', union: false },
      { base: 'bowlingBash', partner: 'swordMastery', evolvesInto: 'stormBlast', union: false },
    ]);
  });

  it('AC-1: Bowling Bash is the base of two recipes; Frenzy is still the only union', () => {
    const recipes = CHARACTERS.knight.evolutions;
    expect(recipes.filter((recipe) => recipe.base === 'bowlingBash')).toHaveLength(2);
    expect(recipes.filter((recipe) => recipe.union).map((recipe) => recipe.evolvesInto)).toEqual([
      'frenzy',
    ]);
  });

  it('AC-1: the three are skill evolutions named as in knight.md, SkillDefs in no pool, no upgrades', () => {
    for (const [id, name] of [
      ['dragonBreath', 'Dragon Breath'],
      ['windCutter', 'Wind Cutter'],
      ['stormBlast', 'Storm Blast'],
    ] as const) {
      expect(EVOLUTIONS[id].kind, id).toBe('skill');
      expect(EVOLUTIONS[id].name, id).toBe(name);
      expect(SKILLS[id], id).toBeDefined();
      expect(SKILLS[id].upgrades, id).toEqual([]);
      for (const character of Object.values(CHARACTERS)) {
        expect(character.skillPool as readonly string[], `${id} in ${character.id}`).not.toContain(
          id,
        );
      }
    }
  });

  it('AC-1: each evolution keeps its base tags (element neutral, base families)', () => {
    expect(SKILLS.dragonBreath.tags).toEqual(SKILLS.brandishSpear.tags);
    expect(SKILLS.windCutter.tags).toEqual(SKILLS.bowlingBash.tags);
    expect(SKILLS.stormBlast.tags).toEqual(SKILLS.bowlingBash.tags);
    expect(SKILLS.dragonBreath.tags.families).toContain('spear');
    expect(SKILLS.windCutter.tags.families).toContain('melee');
    expect(SKILLS.stormBlast.tags.families).toContain('melee');
  });

  it('AC-1: the real class and evolution data has no problems', () => {
    const evolutions = Object.values(EVOLUTIONS).map((def) => ({ id: def.id, kind: def.kind }));
    expect(evolutionDataProblems(realClasses(), evolutions)).toEqual([]);
  });

  it('AC-1: the explicit complete list is the Knight only (the Wizard is not checked)', () => {
    expect([...COMPLETE_EVOLUTION_CLASSES]).toEqual(['knight']);
  });

  it('AC-1: every Knight pool entry can evolve (the real data passes the check)', () => {
    expect(unevolvableEntryProblems(realClasses(), COMPLETE_EVOLUTION_CLASSES)).toEqual([]);
  });

  it('AC-1: the Wizard, whose recipes come in phase 21, is not reported when it is not listed', () => {
    expect(unevolvableEntryProblems(realClasses(), ['knight'])).toEqual([]);
    // Listing the Wizard would report its entries (it has no recipes yet): proves it is skipped above.
    expect(unevolvableEntryProblems(realClasses(), ['wizard']).length).toBeGreaterThan(0);
  });
});

describe('AC-1: unevolvableEntryProblems with made-up classes', () => {
  type Kind = 'skill' | 'passive';
  const entry = (id: string, kind: Kind) => ({ id, kind });
  const hero = (
    recipes: { base: string; partner: string; evolvesInto: string; union: boolean }[],
  ) => ({
    id: 'hero',
    entries: [
      entry('a', 'skill'),
      entry('b', 'skill'),
      entry('p', 'passive'),
      entry('q', 'passive'),
    ],
    recipes,
  });
  const recipe = (base: string, partner: string, union = false) => ({
    base,
    partner,
    evolvesInto: `evo-${base}-${partner}`,
    union,
  });

  it('AC-1: a class where every entry is a base is clean', () => {
    const classes = [
      hero([recipe('a', 'p'), recipe('b', 'p'), recipe('p', 'q'), recipe('q', 'p')]),
    ];
    expect(unevolvableEntryProblems(classes, ['hero'])).toEqual([]);
  });

  it('AC-1: a union partner counts as an entry that can evolve, a plain partner does not', () => {
    const unionOk = [hero([recipe('a', 'b', true), recipe('p', 'q'), recipe('q', 'p')])];
    expect(unevolvableEntryProblems(unionOk, ['hero'])).toEqual([]);
    const plain = [hero([recipe('a', 'b'), recipe('p', 'q'), recipe('q', 'p')])];
    expect(unevolvableEntryProblems(plain, ['hero'])).toEqual(['hero: entry b cannot evolve']);
  });

  it('AC-1: one message per unevolvable entry, in entry order, naming the class and the entry', () => {
    const problems = unevolvableEntryProblems([hero([recipe('a', 'p')])], ['hero']);
    expect(problems).toEqual([
      'hero: entry b cannot evolve',
      'hero: entry p cannot evolve',
      'hero: entry q cannot evolve',
    ]);
  });

  it('AC-1: a class that is not in the complete list is never checked; an empty list checks nothing', () => {
    const broken = [hero([])];
    expect(unevolvableEntryProblems(broken, [])).toEqual([]);
    expect(unevolvableEntryProblems(broken, ['someoneElse'])).toEqual([]);
    expect(unevolvableEntryProblems(broken, ['hero'])).toHaveLength(4);
  });
});

describe('AC-3/4/5: data of the three evolutions (Numbers table)', () => {
  it('AC-3: Dragon Breath: cone, 70 dmg, 4000 ms, range 180, angle 60, no push, burn 100 % 3000 ms strength 4, densest aim', () => {
    const def = SKILLS.dragonBreath;
    expect(def.kind).toBe('cone');
    expect(def.base).toMatchObject({ damage: 70, cooldownMs: 4000, range: 180, area: 60 });
    expect(def.knockbackPx).toBe(0);
    expect(def.statusOnHit).toMatchObject({
      status: 'burn',
      chancePercent: 100,
      durationMs: 3000,
      strength: 4,
    });
    expect((def as unknown as { coneAim: string }).coneAim).toBe('densest');
    expect(def.callOut).toBe(true);
  });

  it('AC-3: Brandish Spear aims at the densest group (slice 42); only cones have a cone aim', () => {
    expect((SKILLS.brandishSpear as unknown as { coneAim: string }).coneAim).toBe('densest');
    for (const def of Object.values(SKILLS)) {
      const aim = (def as unknown as { coneAim: string | null }).coneAim;
      if (def.kind === 'cone') expect(aim, def.id).not.toBeNull();
      else expect(aim, def.id).toBeNull();
    }
  });

  it('AC-4: Wind Cutter: nova, 28 dmg x 2 hits, 1400 ms, radius 120, knockback 80, windSpin look', () => {
    const def = SKILLS.windCutter;
    expect(def.kind).toBe('nova');
    expect(def.base).toMatchObject({ damage: 28, cooldownMs: 1400, range: 120 });
    expect(def.knockbackPx).toBe(80);
    expect((def as unknown as { hitsPerCast: number }).hitsPerCast).toBe(2);
    expect(def.look).toBe('windSpin');
    expect(def.callOut).toBe(true);
  });

  it('AC-4: hitsPerCast is 1 on every other skill', () => {
    for (const def of Object.values(SKILLS)) {
      if (def.id === 'windCutter') continue;
      expect((def as unknown as { hitsPerCast: number }).hitsPerCast, def.id).toBe(1);
    }
  });

  it('AC-5: Storm Blast: strike, 40 dmg, 1600 ms, reach 100, 3 targets, launch 200 / path push 40, landing blast 80 px x 0.6, push 40', () => {
    const def = SKILLS.stormBlast;
    expect(def.kind).toBe('strike');
    expect(def.base).toMatchObject({ damage: 40, cooldownMs: 1600, range: 100, count: 3 });
    expect(def.targetRule).toBe(SKILLS.bowlingBash.targetRule);
    expect(def.launch).toMatchObject({
      distancePx: 200,
      pathPushPx: 40,
      landingBlast: { radiusPx: 80, damageFraction: 0.6, pushPx: 40 },
    });
    expect(def.callOut).toBe(true);
  });

  it('AC-5: Bowling Bash has no landing blast', () => {
    expect(
      (SKILLS.bowlingBash.launch as unknown as { landingBlast: unknown }).landingBlast,
    ).toBeNull();
  });

  it('AC-1: skill validation passes on the real table', () => {
    expect(skillDataProblems(Object.values(SKILLS))).toEqual([]);
  });
});

describe('skillDataProblems: the new fields (Implementation plan 1)', () => {
  const problemsOf = (id: string, overrides: Record<string, unknown>): string[] => {
    const shape = {
      id,
      tags: SKILLS.dragonBreath.tags,
      requires: [],
      ...overrides,
    } as unknown as SkillShape;
    return skillDataProblems([shape]);
  };

  it('a cone without coneAim, or a non-cone with one, is a problem', () => {
    expect(problemsOf('c', { kind: 'cone', coneAim: null }).join('\n')).toContain('c');
    expect(problemsOf('n', { kind: 'nova', coneAim: 'move' }).join('\n')).toContain('n');
    expect(problemsOf('c', { kind: 'cone', coneAim: 'densest' })).toEqual([]);
  });

  it('hitsPerCast must be an integer >= 1 and above 1 only on novas', () => {
    expect(problemsOf('x', { kind: 'nova', hitsPerCast: 0 }).length).toBeGreaterThan(0);
    expect(problemsOf('x', { kind: 'nova', hitsPerCast: 1.5 }).length).toBeGreaterThan(0);
    expect(problemsOf('x', { kind: 'strike', hitsPerCast: 2 }).length).toBeGreaterThan(0);
    expect(problemsOf('x', { kind: 'nova', hitsPerCast: 2 })).toEqual([]);
  });

  it('a landing blast needs radius > 0, push > 0 and a fraction in (0, 1]', () => {
    const launch = (landingBlast: Record<string, number>) => ({
      kind: 'strike',
      launch: { distancePx: 200, pathPushPx: 40, landingBlast },
    });
    const sound = { radiusPx: 80, damageFraction: 0.6, pushPx: 40 };
    expect(problemsOf('s', launch(sound))).toEqual([]);
    expect(problemsOf('s', launch({ ...sound, radiusPx: 0 })).length).toBeGreaterThan(0);
    expect(problemsOf('s', launch({ ...sound, pushPx: 0 })).length).toBeGreaterThan(0);
    expect(problemsOf('s', launch({ ...sound, damageFraction: 0 })).length).toBeGreaterThan(0);
    expect(problemsOf('s', launch({ ...sound, damageFraction: 1.01 })).length).toBeGreaterThan(0);
    expect(problemsOf('s', launch({ ...sound, damageFraction: 1 }))).toEqual([]);
  });
});
