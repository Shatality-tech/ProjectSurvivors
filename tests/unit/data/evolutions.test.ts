import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../../../src/data/characters';
import { EVOLUTIONS } from '../../../src/data/evolutions';
import { UPGRADES } from '../../../src/data/upgrades';
import { SKILLS } from '../../../src/data/skills';
import { evolutionDataProblems } from '../../../src/progression/rules/evolutionValidation';

// Slice 19 AC-2 and AC-5: the Knight recipe and the real data against the validation rules.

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

describe('evolution data', () => {
  it('AC-2: the Knight has exactly one recipe: hpRecovery + swordMastery -> tensionRelax, not a union', () => {
    expect(CHARACTERS.knight.evolutions[0]).toEqual({
      base: 'hpRecovery',
      partner: 'swordMastery',
      evolvesInto: 'tensionRelax',
      union: false,
    });
  });

  it('AC-2: the Wizard has no recipes', () => {
    expect(CHARACTERS.wizard.evolutions).toEqual([]);
  });

  it('AC-2: Tension Relax is a passive evolution named "Tension Relax" with a card effect text', () => {
    const def = EVOLUTIONS.tensionRelax;
    expect(def.id).toBe('tensionRelax');
    expect(def.name).toBe('Tension Relax');
    expect(def.kind).toBe('passive');
    expect(def.effect.length).toBeGreaterThan(0);
  });

  it('AC-5: Tension Relax rest regen is +3 HP/s, x3 after 2000 ms without damage', () => {
    const def = EVOLUTIONS.tensionRelax;
    if (def.kind !== 'passive') throw new Error('Tension Relax must be a passive');
    expect(def.restRegen).toEqual({ hpPerSecond: 3, multiplier: 3, afterMs: 2000 });
  });

  it('AC-2: the real class and evolution data has no problems', () => {
    const evolutions = Object.values(EVOLUTIONS).map((def) => ({ id: def.id, kind: def.kind }));
    expect(evolutionDataProblems(realClasses(), evolutions)).toEqual([]);
  });

  it('AC-2: no evolution is in the offer catalog (never a normal card)', () => {
    const offered = new Set<string>(UPGRADES.map((upgrade) => upgrade.id));
    for (const id of Object.keys(EVOLUTIONS)) expect(offered.has(id), id).toBe(false);
  });
});

// Slice 19e AC-1: the three new Knight recipes (Ignition Break, the Frenzy union, Death Bound).

describe('evolution data (slice 19e)', () => {
  it('AC-1: the Knight recipes 10-12 (slice 19e; slice 19f appends 3 more) come after the existing 9 in knight.md order', () => {
    const recipes = CHARACTERS.knight.evolutions;
    expect(recipes.length).toBeGreaterThanOrEqual(12);
    expect(recipes.slice(9, 12)).toEqual([
      { base: 'magnumBreak', partner: 'counterAttack', evolvesInto: 'ignitionBreak', union: false },
      { base: 'provoke', partner: 'endure', evolvesInto: 'frenzy', union: true },
      { base: 'counterAttack', partner: 'hpRecovery', evolvesInto: 'deathBound', union: false },
    ]);
  });

  it('AC-1: Frenzy is the only union recipe of the Knight', () => {
    const unions = CHARACTERS.knight.evolutions.filter((recipe) => recipe.union);
    expect(unions.map((recipe) => recipe.evolvesInto)).toEqual(['frenzy']);
  });

  it('AC-1: the three evolutions are skill evolutions named as in knight.md', () => {
    for (const [id, name] of [
      ['ignitionBreak', 'Ignition Break'],
      ['frenzy', 'Frenzy'],
      ['deathBound', 'Death Bound'],
    ] as const) {
      expect(EVOLUTIONS[id].kind, id).toBe('skill');
      expect(EVOLUTIONS[id].name, id).toBe(name);
    }
  });

  it('AC-1: the three evolutions are SkillDefs in SKILLS, in no class pool, with no upgrades of their own', () => {
    for (const id of ['ignitionBreak', 'frenzy', 'deathBound'] as const) {
      expect(SKILLS[id], id).toBeDefined();
      expect(SKILLS[id].upgrades, id).toEqual([]);
      for (const character of Object.values(CHARACTERS)) {
        const pool = character.skillPool as readonly string[];
        expect(pool, `${id} in ${character.id}`).not.toContain(id);
      }
    }
  });

  it('AC-1: data validation passes with the 12 recipes of slice 19e (still true at 15)', () => {
    const evolutions = Object.values(EVOLUTIONS).map((def) => ({ id: def.id, kind: def.kind }));
    expect(evolutionDataProblems(realClasses(), evolutions)).toEqual([]);
  });
});
