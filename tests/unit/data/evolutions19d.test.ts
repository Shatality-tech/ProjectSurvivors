import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../../../src/data/characters';
import { EVOLUTIONS } from '../../../src/data/evolutions';
import { SKILLS, type SkillId } from '../../../src/data/skills';
import { evolutionDataProblems } from '../../../src/progression/rules/evolutionValidation';
import { skillDataProblems, type SkillShape } from '../../../src/skills/rules/skillValidation';

// Slice 19d AC-1 (recipes and data validation), AC-2 / AC-3 / AC-4 (skill data) and the passive
// evolution data of AC-5. Written from the spec, "Implementation plan" sections 1 and 2.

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

const NEW_RECIPES = [
  { base: 'pierce', partner: 'spearMastery', evolvesInto: 'clashingSpiral', union: false },
  { base: 'spearBoomerang', partner: 'spearMastery', evolvesInto: 'hundredSpears', union: false },
  { base: 'pierce', partner: 'pecoPecoRide', evolvesInto: 'phantomThrust', union: false },
  { base: 'twoHandQuicken', partner: 'spearMastery', evolvesInto: 'spearDynamo', union: false },
  { base: 'swordMastery', partner: 'twoHandQuicken', evolvesInto: 'auraBlade', union: false },
  { base: 'spearMastery', partner: 'swordMastery', evolvesInto: 'enchantBlade', union: false },
  { base: 'pecoPecoRide', partner: 'spearMastery', evolvesInto: 'dragonTraining', union: false },
] as const;

describe('AC-1: Knight recipes', () => {
  it('AC-1: the first 9 Knight recipes: the 2 existing, then the 7 of slice 19d in knight.md order (slice 19e appends 3 more)', () => {
    const recipes = CHARACTERS.knight.evolutions.slice(0, 9);
    expect(recipes).toHaveLength(9);
    expect(recipes[0]!.evolvesInto).toBe('tensionRelax');
    expect(recipes[1]!.evolvesInto).toBe('sonicWave');
    expect(recipes.slice(2)).toEqual(NEW_RECIPES);
  });

  it('AC-1: the real class and evolution data has no problems (pair rules, no pair twice, tags kept)', () => {
    const evolutions = Object.values(EVOLUTIONS).map((def) => ({ id: def.id, kind: def.kind }));
    expect(evolutionDataProblems(realClasses(), evolutions)).toEqual([]);
  });

  it('AC-1: the three skill evolutions point at their own skills and keep their base tags', () => {
    const pairs = [
      ['clashingSpiral', 'pierce'],
      ['hundredSpears', 'spearBoomerang'],
      ['phantomThrust', 'pierce'],
    ] as const;
    for (const [evolution, base] of pairs) {
      const def = EVOLUTIONS[evolution];
      expect(def.kind, evolution).toBe('skill');
      if (def.kind !== 'skill') continue;
      expect(def.skill, evolution).toBe(evolution);
      expect(SKILLS[def.skill].tags, evolution).toEqual(SKILLS[base].tags);
    }
  });

  it('AC-1: the four passive evolutions are passives with a name and a card effect text', () => {
    const names = {
      spearDynamo: 'Spear Dynamo',
      auraBlade: 'Aura Blade',
      enchantBlade: 'Enchant Blade',
      dragonTraining: 'Dragon Training',
    } as const;
    for (const [id, name] of Object.entries(names)) {
      const def = EVOLUTIONS[id as keyof typeof names];
      expect(def.kind, id).toBe('passive');
      expect(def.name, id).toBe(name);
      expect(def.effect.length, id).toBeGreaterThan(0);
    }
  });

  it('AC-1: the skill evolutions have their names', () => {
    expect(EVOLUTIONS.clashingSpiral.name).toBe('Clashing Spiral');
    expect(EVOLUTIONS.hundredSpears.name).toBe('Hundred Spears');
    expect(EVOLUTIONS.phantomThrust.name).toBe('Phantom Thrust');
  });

  it('AC-1: the three new skills are in no class pool', () => {
    for (const id of ['clashingSpiral', 'hundredSpears', 'phantomThrust'] as const) {
      expect(CHARACTERS.knight.skillPool, id).not.toContain(id);
      expect(CHARACTERS.wizard.skillPool, id).not.toContain(id);
    }
  });

  it('AC-1: no skill has both spear and melee (Enchant Blade would double-count)', () => {
    for (const skill of Object.values(SKILLS)) {
      const families = skill.tags.families;
      expect(families.includes('spear') && families.includes('melee'), skill.id).toBe(false);
    }
  });
});

describe('AC-5: passive evolution data (Numbers table)', () => {
  const passive = (id: 'spearDynamo' | 'auraBlade' | 'enchantBlade' | 'dragonTraining') => {
    const def = EVOLUTIONS[id];
    if (def.kind !== 'passive') throw new Error(`${id} must be a passive`);
    return def;
  };

  it('AC-5: Tension Relax keeps its rest regen and has neutral new fields', () => {
    const def = EVOLUTIONS.tensionRelax;
    if (def.kind !== 'passive') throw new Error('Tension Relax must be a passive');
    expect(def.restRegen).toEqual({ hpPerSecond: 3, multiplier: 3, afterMs: 2000 });
    expect(def.keptBaseLevel).toBe(0);
    expect(def.skillModifiers).toEqual([]);
    expect(def.moveSpeedBonus).toBe(0);
  });

  it('AC-5: the four new passive evolutions keep the base at Lv 5 and have no rest regen', () => {
    for (const id of ['spearDynamo', 'auraBlade', 'enchantBlade', 'dragonTraining'] as const) {
      expect(passive(id).keptBaseLevel, id).toBe(5);
      expect(passive(id).restRegen, id).toBeNull();
    }
  });

  it('AC-5: Spear Dynamo adds +15 % damage and -10 % cooldown to every skill', () => {
    expect(passive('spearDynamo').skillModifiers).toEqual([
      { stat: 'damage', filter: {}, add: 0, bonus: 0.15 },
      { stat: 'cooldownMs', filter: {}, add: 0, bonus: -0.1 },
    ]);
    expect(passive('spearDynamo').moveSpeedBonus).toBe(0);
  });

  it('AC-5: Aura Blade adds +25 % melee damage and +5 flat per melee hit', () => {
    expect(passive('auraBlade').skillModifiers).toEqual([
      { stat: 'damage', filter: { family: 'melee' }, add: 5, bonus: 0.25 },
    ]);
  });

  it('AC-5: Enchant Blade adds +15 % damage and +4 flat to spear and melee skills', () => {
    expect(passive('enchantBlade').skillModifiers).toEqual([
      { stat: 'damage', filter: { family: 'spear' }, add: 4, bonus: 0.15 },
      { stat: 'damage', filter: { family: 'melee' }, add: 4, bonus: 0.15 },
    ]);
  });

  it('AC-5: Dragon Training adds +20 % spear range, +15 % spear damage and +20 % move speed', () => {
    expect(passive('dragonTraining').skillModifiers).toEqual([
      { stat: 'range', filter: { family: 'spear' }, add: 0, bonus: 0.2 },
      { stat: 'damage', filter: { family: 'spear' }, add: 0, bonus: 0.15 },
    ]);
    expect(passive('dragonTraining').moveSpeedBonus).toBe(0.2);
  });
});

describe('AC-2: Clashing Spiral data', () => {
  const def = SKILLS.clashingSpiral;

  it('AC-2: a strike, 18 dmg, 1000 ms, reach 150, 5 hits on every size, toughest target', () => {
    expect(def.kind).toBe('strike');
    expect(def.base.damage).toBe(18);
    expect(def.base.cooldownMs).toBe(1000);
    expect(def.base.range).toBe(150);
    expect(def.hitsBySize).toEqual({ small: 5, medium: 5, large: 5 });
    expect(def.targetRule).toBe('toughest');
    expect(def.look).toBe('drill');
    expect(def.tags).toEqual(SKILLS.pierce.tags);
  });

  it('AC-2: the finisher bursts 60 px for 5/3 of a hit and pushes 30 px', () => {
    expect(def.finisher).not.toBeNull();
    expect(def.finisher!.radiusPx).toBe(60);
    expect(def.finisher!.damageScale).toBeCloseTo(30 / 18, 9);
    expect(def.finisher!.pushPx).toBe(30);
    expect(def.freeThrow).toBeNull();
  });
});

describe('AC-3: Hundred Spears data', () => {
  const def = SKILLS.hundredSpears;

  it('AC-3: a strike, 7 dmg, 1600 ms, reach 200, 10 hits on every size, boss first', () => {
    expect(def.kind).toBe('strike');
    expect(def.base.damage).toBe(7);
    expect(def.base.cooldownMs).toBe(1600);
    expect(def.base.range).toBe(200);
    expect(def.hitsBySize).toEqual({ small: 10, medium: 10, large: 10 });
    expect(def.targetRule).toBe('bossFirst');
    expect(def.look).toBe('flurry');
    expect(def.tags).toEqual(SKILLS.spearBoomerang.tags);
  });

  it('AC-3: splash is 5 x one stab within 50 px with no push; free spear: Spear Boomerang Lv 5 at 10 %', () => {
    expect(def.finisher).toEqual({ radiusPx: 50, damageScale: 5, pushPx: 0 });
    expect(def.freeThrow).toEqual({ skill: 'spearBoomerang', level: 5, chancePercent: 10 });
  });
});

describe('AC-5: Phantom Thrust data', () => {
  const def = SKILLS.phantomThrust;

  it('AC-5: a line, 14 dmg, 1000 ms, 260 long, 40 wide, 3 thrusts on 2 lines, no push, pull to 30 px', () => {
    expect(def.kind).toBe('line');
    expect(def.base.damage).toBe(14);
    expect(def.base.cooldownMs).toBe(1000);
    expect(def.base.range).toBe(260);
    expect(def.base.area).toBe(40);
    expect(def.base.count).toBe(3);
    expect((def as unknown as { lineTargets: number | null }).lineTargets).toBe(2);
    expect(def.knockbackPx).toBe(0);
    expect(def.pullToPx).toBe(30);
    expect(def.look).toBe('phantom');
    expect(def.tags).toEqual(SKILLS.pierce.tags);
  });
});

describe('AC-2: new SkillDef fields on every entry', () => {
  it('AC-2: only strikes may use a non-nearest target rule; every other kind says nearest', () => {
    for (const skill of Object.values(SKILLS)) {
      if (skill.kind !== 'strike') expect(skill.targetRule, skill.id).toBe('nearest');
    }
  });

  it('AC-2: finisher and freeThrow belong to strikes, pullToPx to lines; the rest are null', () => {
    for (const skill of Object.values(SKILLS)) {
      if (skill.kind !== 'strike') {
        expect(skill.finisher, skill.id).toBeNull();
        expect(skill.freeThrow, skill.id).toBeNull();
      }
      if (skill.kind !== 'line') expect(skill.pullToPx, skill.id).toBeNull();
    }
  });

  it('AC-2: Pierce keeps its neutral values (no pull, no finisher)', () => {
    expect(SKILLS.pierce.targetRule).toBe('nearest');
    expect(SKILLS.pierce.finisher).toBeNull();
    expect(SKILLS.pierce.pullToPx).toBeNull();
  });

  it('AC-2: the real skill table has no validation problems', () => {
    expect(skillDataProblems(Object.values(SKILLS))).toEqual([]);
  });
});

describe('AC-2 / AC-3 / AC-4: skill validation rejects bad data', () => {
  const ids = Object.keys(SKILLS) as SkillId[];

  /** The real table as shapes, with the entry `id` patched by `override`. */
  function tableWith(id: SkillId, override: Record<string, unknown>): SkillShape[] {
    return ids.map((entry) => (entry === id ? { ...SKILLS[entry], ...override } : SKILLS[entry]));
  }
  const problemCount = (id: SkillId, override: Record<string, unknown>): number =>
    skillDataProblems(tableWith(id, override)).filter((problem) => problem.startsWith(`${id}:`))
      .length;

  it('AC-2: a non-nearest target rule on a non-strike is a problem', () => {
    expect(problemCount('pierce', { targetRule: 'toughest' })).toBeGreaterThan(0);
    expect(problemCount('fireBolt', { targetRule: 'bossFirst' })).toBeGreaterThan(0);
  });

  it('AC-2: a finisher on a non-strike is a problem', () => {
    const finisher = { radiusPx: 60, damageScale: 1, pushPx: 0 };
    expect(problemCount('pierce', { finisher })).toBeGreaterThan(0);
  });

  it('AC-2: a finisher with radius 0, scale 0 or a negative push is a problem', () => {
    const good = { radiusPx: 60, damageScale: 1, pushPx: 0 };
    const bad = (patch: Record<string, unknown>) =>
      problemCount('clashingSpiral', { finisher: { ...good, ...patch } });
    expect(bad({ radiusPx: 0 })).toBeGreaterThan(0);
    expect(bad({ damageScale: 0 })).toBeGreaterThan(0);
    expect(bad({ pushPx: -1 })).toBeGreaterThan(0);
    expect(bad({})).toBe(0);
  });

  it('AC-3: a freeThrow on a non-strike is a problem', () => {
    const freeThrow = { skill: 'spearBoomerang', level: 5, chancePercent: 10 };
    expect(problemCount('pierce', { freeThrow })).toBeGreaterThan(0);
  });

  it('AC-3: a freeThrow of an unknown or non-bounce skill, a level or a chance out of range is a problem', () => {
    const good = { skill: 'spearBoomerang', level: 5, chancePercent: 10 };
    const bad = (patch: Record<string, unknown>) =>
      problemCount('hundredSpears', { freeThrow: { ...good, ...patch } });
    expect(bad({ skill: 'doesNotExist' })).toBeGreaterThan(0);
    expect(bad({ skill: 'pierce' })).toBeGreaterThan(0);
    expect(bad({ level: 0 })).toBeGreaterThan(0);
    expect(bad({ level: 6 })).toBeGreaterThan(0);
    expect(bad({ chancePercent: 0 })).toBeGreaterThan(0);
    expect(bad({ chancePercent: 101 })).toBeGreaterThan(0);
    expect(bad({ chancePercent: 100 })).toBe(0);
  });

  it('AC-4: pullToPx on a non-line is a problem', () => {
    expect(problemCount('bash', { pullToPx: 30 })).toBeGreaterThan(0);
  });

  it('AC-4: a negative pullToPx, or a pull together with a knockback, is a problem', () => {
    expect(problemCount('phantomThrust', { pullToPx: -1 })).toBeGreaterThan(0);
    expect(problemCount('phantomThrust', { knockbackPx: 10 })).toBeGreaterThan(0);
    expect(problemCount('phantomThrust', { pullToPx: 0 })).toBe(0);
  });
});
