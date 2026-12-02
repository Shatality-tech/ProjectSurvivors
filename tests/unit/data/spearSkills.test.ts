import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../../../src/data/characters';
import { ENEMIES } from '../../../src/data/enemies';
import { EVOLUTIONS } from '../../../src/data/evolutions';
import { PASSIVES } from '../../../src/data/passives';
import { MAX_SKILLS_OF_KIND, SKILLS } from '../../../src/data/skills';
import { UPGRADES } from '../../../src/data/upgrades';
import { evolutionDataProblems } from '../../../src/progression/rules/evolutionValidation';
import { levelStats } from '../../../src/skills/rules/skillStats';
import { skillDataProblems } from '../../../src/skills/rules/skillValidation';

// Slice 19b AC-4 (pool and data), plus the numbers of AC-1, AC-2 and AC-5 as data.

const KNIGHT_ORDER = [
  'bash',
  'magnumBreak',
  'provoke',
  'endure',
  'pierce',
  'spearStab',
  'swordMastery',
  'hpRecovery',
  'spearMastery',
  'pecoPecoRide',
];

describe('AC-4: enemy sizes', () => {
  it('AC-4: walker and swarmer are small, brute is medium, boss is large', () => {
    expect(ENEMIES.walker.size).toBe('small');
    expect(ENEMIES.swarmer.size).toBe('small');
    expect(ENEMIES.brute.size).toBe('medium');
    expect(ENEMIES.boss.size).toBe('large');
  });

  it('AC-4: every enemy has a size', () => {
    for (const enemy of Object.values(ENEMIES)) {
      expect(['small', 'medium', 'large'], enemy.id).toContain(enemy.size);
    }
  });
});

describe('AC-4: Knight pool and catalog', () => {
  it('AC-4: the Knight skill pool and class passives list the new entries', () => {
    expect(CHARACTERS.knight.skillPool).toEqual([
      'bash',
      'magnumBreak',
      'provoke',
      'endure',
      'pierce',
      'spearStab',
      'bowlingBash',
      'brandishSpear',
      'spearBoomerang',
      'counterAttack',
    ]);
    expect(CHARACTERS.knight.classPassives).toEqual([
      'swordMastery',
      'hpRecovery',
      'spearMastery',
      'pecoPecoRide',
      'twoHandQuicken',
    ]);
  });

  it('AC-4: the Wizard pool is unchanged', () => {
    expect(CHARACTERS.wizard.skillPool).toEqual(['fireBolt', 'sight']);
    expect(CHARACTERS.wizard.classPassives).toEqual([]);
  });

  it('AC-4: the Knight entries appear in UPGRADES in the Knight offer order', () => {
    const knightEntries = new Set<string>(KNIGHT_ORDER);
    const order = UPGRADES.filter((entry) => knightEntries.has(entry.id)).map((entry) => entry.id);
    expect(order).toEqual(KNIGHT_ORDER);
  });

  it('AC-4: Spear Mastery and Peco Peco Ride are class-only passives; Sonic Wave is no upgrade entry', () => {
    expect(PASSIVES.spearMastery.classOnly).toBe(true);
    expect(PASSIVES.pecoPecoRide.classOnly).toBe(true);
    expect(UPGRADES.map((entry) => entry.id)).not.toContain('sonicWave');
    for (const character of Object.values(CHARACTERS)) {
      expect(character.skillPool).not.toContain('sonicWave');
    }
  });

  it('AC-4: Wizard catalog order is unchanged relative to the old entries', () => {
    const wizardIds = new Set<string>([
      'fireBolt',
      'sight',
      'swiftness',
      'might',
      'haste',
      'magnet',
    ]);
    expect(UPGRADES.filter((entry) => wizardIds.has(entry.id)).map((entry) => entry.id)).toEqual([
      'fireBolt',
      'sight',
      'swiftness',
      'might',
      'haste',
      'magnet',
    ]);
  });
});

describe('AC-4: recipe and evolution data', () => {
  it('AC-4: the Knight list has bash + swordMastery -> sonicWave (skill, not a union) after Tension Relax', () => {
    expect(CHARACTERS.knight.evolutions.slice(0, 2)).toEqual([
      { base: 'hpRecovery', partner: 'swordMastery', evolvesInto: 'tensionRelax', union: false },
      { base: 'bash', partner: 'swordMastery', evolvesInto: 'sonicWave', union: false },
    ]);
  });

  it('AC-4: Sonic Wave is a skill evolution that points at the sonicWave skill, with a card effect text', () => {
    const def = EVOLUTIONS.sonicWave;
    expect(def.id).toBe('sonicWave');
    expect(def.name).toBe('Sonic Wave');
    expect(def.kind).toBe('skill');
    if (def.kind !== 'skill') throw new Error('Sonic Wave must be a skill evolution');
    expect(def.skill).toBe('sonicWave');
    expect(def.effect.length).toBeGreaterThan(0);
  });

  it('AC-4: Sonic Wave is in no class skill pool and no UPGRADES entry', () => {
    for (const character of Object.values(CHARACTERS)) {
      expect(character.skillPool as readonly string[]).not.toContain('sonicWave');
    }
    expect(UPGRADES.some((entry) => entry.id === 'sonicWave')).toBe(false);
  });

  it('AC-4: the skill table has no problems (line, strike and hits-by-size rules)', () => {
    expect(skillDataProblems(Object.values(SKILLS))).toEqual([]);
  });
});

describe('AC-4: skill evolution validation (tags kept from the base)', () => {
  type Kind = 'skill' | 'passive';
  const entry = (id: string, kind: Kind) => ({ id, kind });
  const tagsById = (overrides: Record<string, unknown> = {}) => {
    const tags: Record<string, unknown> = {
      base: { damageType: 'physical', element: 'neutral', families: ['melee'] },
      evoSkill: { damageType: 'physical', element: 'neutral', families: ['melee'] },
      ...overrides,
    };
    return (id: string) => tags[id];
  };
  const classes = [
    {
      id: 'hero',
      entries: [entry('base', 'skill'), entry('partner', 'passive')],
      recipes: [{ base: 'base', partner: 'partner', evolvesInto: 'evoSkill', union: false }],
    },
  ];
  const evolutions = [{ id: 'evoSkill', kind: 'skill' as const, skill: 'evoSkill' }];

  // ASSUMPTION about the signature (spec: "the data test passes the tags in, e.g. a tagsOf(id)
  // input"): evolutionDataProblems(classes, evolutions, tagsOf). Only this helper changes if not.
  const problems = (tagsOf: (id: string) => unknown): string[] =>
    (
      evolutionDataProblems as unknown as (
        classes: unknown,
        evolutions: unknown,
        tagsOf: (id: string) => unknown,
      ) => string[]
    )(classes, evolutions, tagsOf);

  it('AC-4: an evolved skill that keeps every tag of its base has no problems', () => {
    expect(problems(tagsById())).toEqual([]);
  });

  it('AC-4: an evolved skill with another damage type is a problem', () => {
    const result = problems(
      tagsById({
        evoSkill: { damageType: 'magic', element: 'neutral', families: ['melee'] },
      }),
    );
    expect(result.length).toBeGreaterThan(0);
  });

  it('AC-4: an evolved skill with another element is a problem', () => {
    const result = problems(
      tagsById({
        evoSkill: { damageType: 'physical', element: 'fire', families: ['melee'] },
      }),
    );
    expect(result.length).toBeGreaterThan(0);
  });

  it('AC-4: an evolved skill that drops a family of its base is a problem', () => {
    const result = problems(
      tagsById({
        evoSkill: { damageType: 'physical', element: 'neutral', families: [] },
      }),
    );
    expect(result.length).toBeGreaterThan(0);
  });

  it('AC-4: extra families on the evolved skill are fine', () => {
    const result = problems(
      tagsById({
        evoSkill: { damageType: 'physical', element: 'neutral', families: ['melee', 'spear'] },
      }),
    );
    expect(result).toEqual([]);
  });

  it('AC-4: the real data (Sonic Wave keeps every Bash tag) has no evolution problems', () => {
    const tagsOf = (id: string) => SKILLS[id as keyof typeof SKILLS]?.tags;
    const realClasses = Object.values(CHARACTERS).map((character) => ({
      id: character.id,
      entries: [...character.skillPool, ...character.classPassives].map((id) => ({
        id,
        kind: id in SKILLS ? 'skill' : 'passive',
      })),
      recipes: [...character.evolutions],
    }));
    const realEvolutions = Object.values(EVOLUTIONS).map((def) => ({
      id: def.id,
      kind: def.kind,
      skill: def.kind === 'skill' ? def.skill : undefined,
    }));
    const call = evolutionDataProblems as unknown as (
      classes: unknown,
      evolutions: unknown,
      tagsOf: (id: string) => unknown,
    ) => string[];
    expect(call(realClasses, realEvolutions, tagsOf)).toEqual([]);
    expect(SKILLS.sonicWave.tags).toEqual(SKILLS.bash.tags);
  });
});

describe('Spear Stab, Pierce and Sonic Wave data (AC-1, AC-2, AC-5)', () => {
  it('AC-1: Spear Stab is a line skill: 15 dmg, 1500 ms, length 200, width 30, 1 thrust, push 30, spear family', () => {
    const def = SKILLS.spearStab;
    expect(def.kind).toBe('line');
    expect(def.tags).toEqual({ damageType: 'physical', element: 'neutral', families: ['spear'] });
    expect(def.base).toEqual({
      damage: 15,
      cooldownMs: 1500,
      count: 1,
      pierce: 0,
      speed: 0,
      range: 200,
      area: 30,
    });
    expect(def.knockbackPx).toBe(30);
    expect(def.statusOnHit).toBeNull();
  });

  it('AC-1: Spear Stab levels: L2 +5 dmg, L3 +40 length, L4 -20% cooldown, L5 +1 thrust', () => {
    const stats = (level: number) =>
      levelStats(SKILLS.spearStab.base, SKILLS.spearStab.upgrades, level);
    expect(stats(2).damage).toBe(20);
    expect(stats(3).range).toBe(240);
    expect(stats(4).cooldownMs).toBeCloseTo(1200, 9);
    expect(stats(5).count).toBe(2);
    expect(SKILLS.spearStab.upgrades).toHaveLength(4);
  });

  it('AC-2: Pierce is a spear strike: 8 dmg, 1200 ms, reach 90, no splash, hits 1 / 2 / 3 by size', () => {
    const def = SKILLS.pierce;
    expect(def.kind).toBe('strike');
    expect(def.tags).toEqual({ damageType: 'physical', element: 'neutral', families: ['spear'] });
    expect(def.base.damage).toBe(8);
    expect(def.base.cooldownMs).toBe(1200);
    expect(def.base.range).toBe(90);
    expect(def.base.area).toBe(0);
    expect(def.hitsBySize).toEqual({ small: 1, medium: 2, large: 3 });
  });

  it('AC-2: Pierce levels: L2 +3 dmg, L3 -20% cooldown, L4 +3 dmg, L5 +1 hit', () => {
    const stats = (level: number) => levelStats(SKILLS.pierce.base, SKILLS.pierce.upgrades, level);
    expect(stats(2).damage).toBe(11);
    expect(stats(3).cooldownMs).toBeCloseTo(960, 9);
    expect(stats(4).damage).toBe(14);
    expect(stats(5).count).toBe(2);
  });

  it('AC-2: no other skill has hits by size', () => {
    for (const def of Object.values(SKILLS)) {
      if (!['pierce', 'clashingSpiral', 'hundredSpears'].includes(def.id)) {
        expect(def.hitsBySize, def.id).toBeNull();
      }
    }
  });

  it('AC-5: Sonic Wave is a line skill with Bash tags: 40 dmg, 800 ms, length 260, width 40, no upgrades, Fatal Blow from L1', () => {
    const def = SKILLS.sonicWave;
    expect(def.kind).toBe('line');
    expect(def.tags).toEqual(SKILLS.bash.tags);
    expect(def.base).toEqual({
      damage: 40,
      cooldownMs: 800,
      count: 1,
      pierce: 0,
      speed: 0,
      range: 260,
      area: 40,
    });
    expect(def.upgrades).toEqual([]);
    expect(def.knockbackPx).toBe(0);
    expect(def.statusOnHit).toEqual({
      status: 'stun',
      chancePercent: 25,
      durationMs: 1000,
      strength: 0,
      fromLevel: 1,
    });
  });

  it('AC-4: the line kind has a skill limit', () => {
    expect(MAX_SKILLS_OF_KIND.line).toBe(6);
  });
});

describe('Sonic Wave card text (code review)', () => {
  it('the evolution effect text contains the skill range, damage and stun chance (no silent desync)', () => {
    const effect = EVOLUTIONS.sonicWave.effect;
    expect(effect).toContain(String(SKILLS.sonicWave.base.range));
    expect(effect).toContain(String(SKILLS.sonicWave.base.damage));
    expect(effect).toContain(String(SKILLS.sonicWave.statusOnHit!.chancePercent));
  });
});
