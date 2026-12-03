import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../../../src/data/characters';
import { EVOLUTIONS } from '../../../src/data/evolutions';
import { MAX_LINE_TARGETS, MAX_LINE_THRUSTS, SKILLS, type SkillId } from '../../../src/data/skills';
import { UPGRADES } from '../../../src/data/upgrades';
import {
  evolutionDataProblems,
  unevolvableEntryProblems,
} from '../../../src/progression/rules/evolutionValidation';
import { levelStats } from '../../../src/skills/rules/skillStats';
import { skillDataProblems } from '../../../src/skills/rules/skillValidation';

// Slice 42b: Pierce is a line skill, Spear Stab is gone, Phantom Thrust grows from Pierce.
// Data-level tests for AC-1, AC-3, AC-4 and AC-5.

const pierceAt = (level: number) => levelStats(SKILLS.pierce.base, SKILLS.pierce.upgrades, level);
const lineTargetsOf = (id: string): unknown =>
  (SKILLS[id as SkillId] as unknown as { lineTargets: number | null }).lineTargets;

describe('AC-1: Pierce is a line of 3 thrusts', () => {
  it('AC-1: kind line, 1 line, 3 thrusts, no hits by size, no push, labels as a line', () => {
    expect(SKILLS.pierce.kind).toBe('line');
    expect(lineTargetsOf('pierce')).toBe(1);
    expect(SKILLS.pierce.base.count).toBe(3);
    expect(SKILLS.pierce.hitsBySize).toBeNull();
    expect(SKILLS.pierce.knockbackPx).toBe(0);
    expect(SKILLS.pierce.pullToPx).toBeNull();
    expect(SKILLS.pierce.labels).toMatchObject({ count: 'thrust', range: 'length', area: 'width' });
  });

  it('AC-1: tags are unchanged: physical, neutral, spear', () => {
    expect(SKILLS.pierce.tags).toEqual({
      damageType: 'physical',
      element: 'neutral',
      families: ['spear'],
    });
  });

  it('AC-1: L1 stats: 7 dmg, 1200 ms, 160 long, 30 wide, 3 thrusts', () => {
    const stats = pierceAt(1);
    expect(stats.damage).toBe(7);
    expect(stats.cooldownMs).toBe(1200);
    expect(stats.range).toBe(160);
    expect(stats.area).toBe(30);
    expect(stats.count).toBe(3);
  });
});

describe('AC-2: Pierce length per level', () => {
  it('AC-2: L1 160 px, L2 160 px, L3 200 px (+40)', () => {
    expect(pierceAt(1).range).toBe(160);
    expect(pierceAt(2).range).toBe(160);
    expect(pierceAt(3).range).toBe(200);
  });

  it('AC-2: L2 +3 damage (10), L4 -20% cooldown (960)', () => {
    expect(pierceAt(2).damage).toBe(10);
    expect(pierceAt(3).cooldownMs).toBe(1200);
    expect(pierceAt(4).cooldownMs).toBeCloseTo(960, 9);
  });
});

describe('AC-3: Pierce L5', () => {
  it('AC-3: L5 stats: count 4, damage 10, range 200, cooldown 960', () => {
    const stats = pierceAt(5);
    expect(stats.count).toBe(4);
    expect(stats.damage).toBe(10);
    expect(stats.range).toBe(200);
    expect(stats.cooldownMs).toBeCloseTo(960, 9);
  });

  it('AC-3: the fifth level adds a thrust, not a line (lineTargets stays 1) and Pierce has exactly 4 upgrades', () => {
    expect(SKILLS.pierce.upgrades).toHaveLength(4);
    expect(lineTargetsOf('pierce')).toBe(1);
  });

  it('AC-3: L1 to L4 have 3 thrusts', () => {
    for (const level of [1, 2, 3, 4]) expect(pierceAt(level).count, `L${level}`).toBe(3);
  });
});

describe('AC-4: Spear Stab gone, pool 14', () => {
  it('AC-4: SKILLS has no spearStab', () => {
    expect(Object.keys(SKILLS)).not.toContain('spearStab');
  });

  it('AC-4: no upgrade entry and no pool or recipe mentions spearStab', () => {
    expect(UPGRADES.map((entry) => entry.id as string)).not.toContain('spearStab');
    expect(CHARACTERS.knight.skillPool as readonly string[]).not.toContain('spearStab');
    const recipeIds = CHARACTERS.knight.evolutions.flatMap((r) => [r.base, r.partner]);
    expect(recipeIds as string[]).not.toContain('spearStab');
  });

  it('AC-4: the Knight pool has 14 entries (9 skills + 5 class passives) and 15 recipes', () => {
    const entries = [...CHARACTERS.knight.skillPool, ...CHARACTERS.knight.classPassives];
    expect(entries).toHaveLength(14);
    expect(CHARACTERS.knight.skillPool).toHaveLength(9);
    expect(CHARACTERS.knight.evolutions).toHaveLength(15);
  });

  it('AC-4: every Knight entry is a base or partner of a recipe', () => {
    const entries = [...CHARACTERS.knight.skillPool, ...CHARACTERS.knight.classPassives];
    const used = new Set<string>(CHARACTERS.knight.evolutions.flatMap((r) => [r.base, r.partner]));
    for (const id of entries) expect(used.has(id), id).toBe(true);
  });

  it('AC-4: lineTargets is set exactly for lines (Sonic Wave 1, Pierce 1, Phantom Thrust 2), null otherwise', () => {
    for (const def of Object.values(SKILLS)) {
      if (def.kind === 'line') {
        expect(lineTargetsOf(def.id), def.id).toBeGreaterThanOrEqual(1);
        expect(lineTargetsOf(def.id), def.id).toBeLessThanOrEqual(2);
      } else {
        expect(lineTargetsOf(def.id), def.id).toBeNull();
      }
    }
    expect(lineTargetsOf('sonicWave')).toBe(1);
    expect(lineTargetsOf('phantomThrust')).toBe(2);
  });

  it('AC-4: Sonic Wave stays one wave: count 1', () => {
    expect(SKILLS.sonicWave.base.count).toBe(1);
  });

  it('AC-4: the skill table and the class/evolution data report no problems; every Knight entry evolves', () => {
    expect(skillDataProblems(Object.values(SKILLS))).toEqual([]);
    const classes = Object.values(CHARACTERS).map((character) => ({
      id: character.id,
      entries: [...character.skillPool, ...character.classPassives].map((id) => ({
        id,
        kind: id in SKILLS ? ('skill' as const) : ('passive' as const),
      })),
      recipes: [...character.evolutions],
    }));
    const evolutions = Object.values(EVOLUTIONS).map((def) => ({ id: def.id, kind: def.kind }));
    expect(evolutionDataProblems(classes, evolutions)).toEqual([]);
    expect(unevolvableEntryProblems(classes, ['knight'])).toEqual([]);
  });
});

describe('AC-4: line caps on the real table', () => {
  it('AC-4: skillDataProblems with the real caps (2 lines, 4 thrusts) reports nothing', () => {
    const check = skillDataProblems as unknown as (s: unknown, limits: unknown) => string[];
    const limits = { maxLineTargets: MAX_LINE_TARGETS, maxLineThrusts: MAX_LINE_THRUSTS };
    expect(check(Object.values(SKILLS), limits)).toEqual([]);
  });
});

describe('AC-5: Phantom Thrust from Pierce', () => {
  it('AC-5: the recipe is Pierce + Peco Peco Ride, a skill evolution, not a union', () => {
    expect(CHARACTERS.knight.evolutions).toContainEqual({
      base: 'pierce',
      partner: 'pecoPecoRide',
      evolvesInto: 'phantomThrust',
      union: false,
    });
    expect(EVOLUTIONS.phantomThrust.kind).toBe('skill');
  });

  it('AC-5: Pierce is the base of two recipes: Clashing Spiral (Spear Mastery) and Phantom Thrust (Peco Peco Ride)', () => {
    const fromPierce = CHARACTERS.knight.evolutions.filter((r) => r.base === 'pierce');
    expect(fromPierce.map((r) => [r.partner, r.evolvesInto])).toEqual([
      ['spearMastery', 'clashingSpiral'],
      ['pecoPecoRide', 'phantomThrust'],
    ]);
  });

  it('AC-5: Clashing Spiral recipe and numbers are unchanged', () => {
    const def = SKILLS.clashingSpiral;
    expect(def.base.damage).toBe(18);
    expect(def.base.cooldownMs).toBe(1000);
    expect(def.base.range).toBe(150);
    expect(def.hitsBySize).toEqual({ small: 5, medium: 5, large: 5 });
  });

  it('AC-5: Phantom Thrust stats: 2 lines x 3 thrusts x 14 dmg, 1000 ms, 260 x 40, pull to 30, no push', () => {
    const def = SKILLS.phantomThrust;
    expect(def.kind).toBe('line');
    expect(lineTargetsOf('phantomThrust')).toBe(2);
    expect(def.base).toEqual({
      damage: 14,
      cooldownMs: 1000,
      count: 3,
      pierce: 0,
      speed: 0,
      range: 260,
      area: 40,
    });
    expect(def.pullToPx).toBe(30);
    expect(def.knockbackPx).toBe(0);
    expect(def.look).toBe('phantom');
  });

  it('AC-5: Phantom Thrust keeps the tags of Pierce', () => {
    expect(SKILLS.phantomThrust.tags).toEqual(SKILLS.pierce.tags);
  });

  it('AC-5: the Phantom Thrust card text does not name Spear Stab', () => {
    const def = EVOLUTIONS.phantomThrust;
    expect(JSON.stringify(def)).not.toContain('Spear Stab');
    expect(SKILLS.phantomThrust.description).not.toContain('Spear Stab');
  });
});
