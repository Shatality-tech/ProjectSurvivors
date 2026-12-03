import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../../../src/data/characters';
import {
  MAX_BOOMERANGS,
  MAX_COOLDOWN_REDUCTION,
  MAX_LAUNCH_TARGETS,
  SKILLS,
  type SkillId,
} from '../../../src/data/skills';
import {
  PASSIVES,
  PASSIVE_MAX_LEVEL,
  PASSIVE_PER_LEVEL,
  PECO_SPEAR_RANGE_PER_LEVEL,
} from '../../../src/data/passives';
import { UPGRADES } from '../../../src/data/upgrades';
import {
  PASSIVE_IDS,
  passiveSkillModifiers,
  statModifiers,
  type PassiveLevels,
} from '../../../src/progression/rules/passives';
import { describeSkillUpgrade, levelStats, skillStats } from '../../../src/skills/rules/skillStats';
import { skillDataProblems, type SkillShape } from '../../../src/skills/rules/skillValidation';
import type { SkillTags } from '../../../src/skills/rules/skillTypes';

// Slice 19c: Bowling Bash, Brandish Spear, Spear Boomerang, Two-Hand Quicken as data (AC-1, AC-2,
// AC-3, AC-5) and the new validation rules (AC-5). Counter Attack: counterAttack.test.ts.

const statsAt = (id: SkillId, level: number) =>
  levelStats(SKILLS[id].base, SKILLS[id].upgrades, level);

describe('AC-1: Bowling Bash data', () => {
  const def = SKILLS.bowlingBash;

  it('AC-1: a melee physical strike: 25 damage, 1600 ms, reach 80, area 0, no knockback, no hits by size', () => {
    expect(def.kind).toBe('strike');
    expect(def.tags).toEqual({ damageType: 'physical', element: 'neutral', families: ['melee'] });
    expect(def.base).toMatchObject({ damage: 25, cooldownMs: 1600, count: 1, range: 80, area: 0 });
    expect(def.knockbackPx).toBe(0);
    expect(def.hitsBySize).toBeNull();
    expect(def.statusOnHit).toBeNull();
  });

  it('AC-1: launch data: 160 px launch, 40 px path push', () => {
    expect(def.launch).toEqual({ distancePx: 160, pathPushPx: 40, landingBlast: null });
  });

  it('AC-1: no other skill launches (launch is null everywhere else; slice 19f: Storm Blast launches too)', () => {
    for (const other of Object.values(SKILLS)) {
      if (other.id !== 'bowlingBash' && other.id !== 'stormBlast') {
        expect(other.launch, other.id).toBeNull();
      }
    }
  });

  it('AC-1: levels: L2 +8 damage, L3 +40 px launch (no stat change), L4 -20 % cooldown, L5 launches 2 targets', () => {
    expect(statsAt('bowlingBash', 2).damage).toBe(33);
    expect(statsAt('bowlingBash', 3).damage).toBe(33);
    expect(statsAt('bowlingBash', 3).cooldownMs).toBe(1600);
    expect(statsAt('bowlingBash', 4).cooldownMs).toBeCloseTo(1280, 9);
    expect(statsAt('bowlingBash', 4).count).toBe(1);
    expect(statsAt('bowlingBash', 5).count).toBe(2);
    expect(def.upgrades).toEqual([
      { damageAdd: 8 },
      { launchAdd: 40 },
      { cooldownPercent: -20 },
      { countAdd: 1 },
    ]);
  });

  it('AC-1: the L3 card reads "+40 px launch"', () => {
    expect(describeSkillUpgrade(def.upgrades[1]!, def.labels)).toBe('+40 px launch');
  });

  it('AC-1: the launch limits: at most 3 targets (slice 19f raised it from 2), 8 boomerang spears', () => {
    expect(MAX_LAUNCH_TARGETS).toBe(3);
    expect(MAX_BOOMERANGS).toBe(8);
    expect(statsAt('bowlingBash', 5).count).toBeLessThanOrEqual(MAX_LAUNCH_TARGETS);
  });
});

describe('AC-2: Brandish Spear data', () => {
  const def = SKILLS.brandishSpear;

  it('AC-2: a spear physical cone: 18 damage, 1800 ms, range 110, angle 120 (in area), count 1, push 40', () => {
    expect(def.kind).toBe('cone');
    expect(def.tags).toEqual({ damageType: 'physical', element: 'neutral', families: ['spear'] });
    expect(def.base).toMatchObject({
      damage: 18,
      cooldownMs: 1800,
      range: 110,
      area: 120,
      count: 1,
    });
    expect(def.knockbackPx).toBe(40);
  });

  it('AC-2: levels: L2 +20 px range, L3 +6 damage, L4 -20 % cooldown, L5 +6 damage and +20 px range', () => {
    expect(statsAt('brandishSpear', 2)).toMatchObject({ range: 130, damage: 18 });
    expect(statsAt('brandishSpear', 3)).toMatchObject({ range: 130, damage: 24 });
    expect(statsAt('brandishSpear', 4).cooldownMs).toBeCloseTo(1440, 9);
    expect(statsAt('brandishSpear', 5)).toMatchObject({ range: 150, damage: 30 });
    expect(def.upgrades).toEqual([
      { rangeAdd: 20 },
      { damageAdd: 6 },
      { cooldownPercent: -20 },
      { damageAdd: 6, rangeAdd: 20 },
    ]);
  });

  it('AC-2: the cone angle never changes with level (area stays 120)', () => {
    for (let level = 1; level <= 5; level++) expect(statsAt('brandishSpear', level).area).toBe(120);
  });
});

describe('AC-3: Spear Boomerang data', () => {
  const def = SKILLS.spearBoomerang;

  it('AC-3: a spear physical bounce: 14 damage, 2000 ms, 1 spear, 500 px/s, range 300, hit radius 10', () => {
    expect(def.kind).toBe('bounce');
    expect(def.tags).toEqual({ damageType: 'physical', element: 'neutral', families: ['spear'] });
    expect(def.base).toMatchObject({
      damage: 14,
      cooldownMs: 2000,
      count: 1,
      speed: 500,
      range: 300,
      area: 0,
    });
    expect(def.radius).toBe(10);
  });

  it('AC-3: levels: L2 +5 damage, L3 +1 spear, L4 +60 px range, L5 +1 spear and +5 damage', () => {
    expect(statsAt('spearBoomerang', 2).damage).toBe(19);
    expect(statsAt('spearBoomerang', 3).count).toBe(2);
    expect(statsAt('spearBoomerang', 4).range).toBe(360);
    expect(statsAt('spearBoomerang', 5)).toMatchObject({ count: 3, damage: 24, range: 360 });
    expect(def.upgrades).toEqual([
      { damageAdd: 5 },
      { countAdd: 1 },
      { rangeAdd: 60 },
      { countAdd: 1, damageAdd: 5 },
    ]);
  });

  it('AC-3: spears are pooled (8): two boomerang skills at L5 would need 6, so the pool fits MAX_SKILLS_OF_KIND.bounce x 3 with room', () => {
    expect(MAX_BOOMERANGS).toBeGreaterThanOrEqual(statsAt('spearBoomerang', 5).count);
  });
});

describe('AC-2 / AC-3: Peco Peco Ride range bonus reaches the cone and the bounce through the spear filter', () => {
  const ZERO: PassiveLevels = Object.fromEntries(
    PASSIVE_IDS.map((id) => [id, 0]),
  ) as unknown as PassiveLevels;
  const limits = { maxCooldownReduction: MAX_COOLDOWN_REDUCTION };
  const withPeco = (level: number) =>
    passiveSkillModifiers(
      statModifiers(
        { ...ZERO, pecoPecoRide: level },
        PASSIVE_PER_LEVEL,
        PASSIVE_MAX_LEVEL,
        PECO_SPEAR_RANGE_PER_LEVEL,
      ),
    );

  it('AC-2: Peco Peco Ride L5 (+30 % spear range) gives Brandish Spear 143 px (110 x 1.3)', () => {
    expect(skillStats(SKILLS.brandishSpear, 1, withPeco(5), limits).range).toBeCloseTo(143, 9);
  });

  it('AC-3: Peco Peco Ride L5 gives Spear Boomerang 390 px (300 x 1.3)', () => {
    expect(skillStats(SKILLS.spearBoomerang, 1, withPeco(5), limits).range).toBeCloseTo(390, 9);
  });

  it('AC-2: it leaves the Bowling Bash reach alone (not a spear skill)', () => {
    expect(skillStats(SKILLS.bowlingBash, 1, withPeco(5), limits).range).toBe(80);
  });
});

describe('AC-5: Two-Hand Quicken data', () => {
  it('AC-5: card name, text and classOnly flag: -5% melee cooldowns, 5 per level, Knight class passive', () => {
    expect(PASSIVES.twoHandQuicken.id).toBe('twoHandQuicken');
    expect(PASSIVES.twoHandQuicken.perLevel).toBe(5);
    expect(PASSIVES.twoHandQuicken.effect).toBe('-5% melee cooldowns');
    expect(PASSIVES.twoHandQuicken.classOnly).toBe(true);
    expect(PASSIVE_PER_LEVEL.twoHandQuicken).toBe(5);
    expect(CHARACTERS.knight.classPassives).toContain('twoHandQuicken');
    expect(CHARACTERS.wizard.classPassives).not.toContain('twoHandQuicken');
  });

  it('AC-5: it is appended last in PASSIVE_IDS', () => {
    expect([...PASSIVE_IDS].slice(-1)).toEqual(['twoHandQuicken']);
  });
});

describe('AC-5: Two-Hand Quicken effect (melee cooldown only, added to the other cooldown cuts)', () => {
  const ZERO: PassiveLevels = Object.fromEntries(
    PASSIVE_IDS.map((id) => [id, 0]),
  ) as unknown as PassiveLevels;
  const limits = { maxCooldownReduction: MAX_COOLDOWN_REDUCTION };
  const modifiersOf = (levels: Partial<PassiveLevels>) =>
    statModifiers(
      { ...ZERO, ...levels },
      PASSIVE_PER_LEVEL,
      PASSIVE_MAX_LEVEL,
      PECO_SPEAR_RANGE_PER_LEVEL,
    );
  const cooldownOf = (id: SkillId, levels: Partial<PassiveLevels>): number =>
    skillStats(SKILLS[id], 1, passiveSkillModifiers(modifiersOf(levels)), limits).cooldownMs;

  it('AC-5: the modifier sheet reports meleeCooldownReduction = 5 % per level (0 at L0, 0.25 at L5)', () => {
    expect(modifiersOf({}).meleeCooldownReduction).toBeCloseTo(0, 9);
    expect(modifiersOf({ twoHandQuicken: 1 }).meleeCooldownReduction).toBeCloseTo(0.05, 9);
    expect(modifiersOf({ twoHandQuicken: 5 }).meleeCooldownReduction).toBeCloseTo(0.25, 9);
  });

  it('AC-5: at L5 Bash 1000 -> 750 ms and Bowling Bash 1600 -> 1200 ms', () => {
    expect(cooldownOf('bash', { twoHandQuicken: 5 })).toBeCloseTo(750, 9);
    expect(cooldownOf('bowlingBash', { twoHandQuicken: 5 })).toBeCloseTo(1200, 9);
  });

  it('AC-5: Pierce (spear, not melee) is unchanged', () => {
    expect(cooldownOf('pierce', { twoHandQuicken: 5 })).toBe(SKILLS.pierce.base.cooldownMs);
    expect(cooldownOf('brandishSpear', { twoHandQuicken: 5 })).toBe(
      SKILLS.brandishSpear.base.cooldownMs,
    );
  });

  it('AC-5: it is added to the other cooldown cuts: Haste L1 (8 %) + Two-Hand Quicken L1 (5 %) cut Bash by 13 %', () => {
    expect(cooldownOf('bash', { haste: 1, twoHandQuicken: 1 })).toBeCloseTo(870, 9);
  });

  it('AC-5: Haste alone still cuts every skill, melee or not (Haste L1 on Pierce 1200 -> 1104)', () => {
    expect(cooldownOf('pierce', { haste: 1 })).toBeCloseTo(1104, 9);
  });

  it('AC-5: level 6 is rejected like every passive (RangeError)', () => {
    expect(() => modifiersOf({ twoHandQuicken: 6 })).toThrow(RangeError);
    expect(() => modifiersOf({ twoHandQuicken: -1 })).toThrow(RangeError);
  });
});

describe('AC-5: the Knight pool offers the 14 entries (Spear Stab removed, slice 42b)', () => {
  const knightEntries = [...CHARACTERS.knight.skillPool, ...CHARACTERS.knight.classPassives];

  it('AC-5: 14 entries: the 9 earlier ones plus Bowling Bash, Brandish Spear, Spear Boomerang, Counter Attack and Two-Hand Quicken', () => {
    expect(knightEntries).toHaveLength(14);
    for (const id of [
      'bowlingBash',
      'brandishSpear',
      'spearBoomerang',
      'counterAttack',
      'twoHandQuicken',
    ]) {
      expect(knightEntries, id).toContain(id);
    }
  });

  it('AC-5: every Knight entry is in the upgrade catalog with max level 5', () => {
    const catalogIds = new Map(UPGRADES.map((entry) => [entry.id as string, entry.maxLevel]));
    for (const id of knightEntries) expect(catalogIds.get(id), id).toBe(5);
  });

  it('AC-5: the Wizard pool is unchanged and offers none of the new entries', () => {
    expect(CHARACTERS.wizard.skillPool).toEqual(['fireBolt', 'sight']);
    expect(CHARACTERS.wizard.classPassives).toEqual([]);
  });

  it('AC-5: Bowling Bash and Brandish Spear are recipe bases since slice 19f (Wind Cutter, Storm Blast, Dragon Breath)', () => {
    const bases = CHARACTERS.knight.evolutions.map((recipe) => recipe.base as string);
    for (const id of ['bowlingBash', 'brandishSpear']) expect(bases, id).toContain(id);
  });

  it('AC-5: the skill table passes validation', () => {
    expect(skillDataProblems(Object.values(SKILLS))).toEqual([]);
  });
});

describe('AC-5: validation of cone, bounce, launch and cooldown 0', () => {
  const SPEAR: SkillTags = { damageType: 'physical', element: 'neutral', families: ['spear'] };
  const BASE = { damage: 10, range: 100, area: 90, cooldownMs: 1000, count: 1, speed: 400 };

  function shape(
    overrides: Record<string, unknown>,
    baseOverrides: Record<string, number> = {},
  ): SkillShape {
    return {
      id: 'probe',
      tags: SPEAR,
      requires: [],
      base: { ...BASE, ...baseOverrides },
      upgrades: [],
      ...overrides,
    };
  }

  const problemsOf = (skill: SkillShape): string[] => skillDataProblems([skill]);

  describe('cone: range > 0 and angle (area) in (0, 360]', () => {
    it('AC-5: a sound cone passes', () => {
      expect(problemsOf(shape({ kind: 'cone' }))).toEqual([]);
    });

    it('AC-5: range 0 fails', () => {
      expect(problemsOf(shape({ kind: 'cone' }, { range: 0 })).length).toBeGreaterThan(0);
    });

    it('AC-5: angle 0 fails; a negative angle fails; 361 fails', () => {
      for (const area of [0, -10, 361]) {
        expect(
          problemsOf(shape({ kind: 'cone' }, { area })).length,
          `area ${area}`,
        ).toBeGreaterThan(0);
      }
    });

    it('AC-5: the angle boundaries 360 (full circle) and a tiny positive angle pass', () => {
      expect(problemsOf(shape({ kind: 'cone' }, { area: 360 }))).toEqual([]);
      expect(problemsOf(shape({ kind: 'cone' }, { area: 0.5 }))).toEqual([]);
    });

    it('AC-5: problem messages start with the skill id', () => {
      for (const problem of problemsOf(shape({ kind: 'cone' }, { range: 0 }))) {
        expect(problem.startsWith('probe: ')).toBe(true);
      }
    });
  });

  describe('bounce: range, speed and count all > 0', () => {
    it('AC-5: a sound bounce passes', () => {
      expect(problemsOf(shape({ kind: 'bounce' }, { area: 0 }))).toEqual([]);
    });

    it('AC-5: range 0, speed 0 or count 0 each fail', () => {
      for (const key of ['range', 'speed', 'count']) {
        expect(
          problemsOf(shape({ kind: 'bounce' }, { area: 0, [key]: 0 })).length,
          key,
        ).toBeGreaterThan(0);
      }
    });
  });

  describe('launch: strikes only, area 0 allowed with it, launchAdd only with launch', () => {
    const strike = { kind: 'strike' };
    const LAUNCH = { distancePx: 160, pathPushPx: 40 };

    it('AC-5: a strike with launch may have area 0', () => {
      expect(problemsOf(shape({ ...strike, launch: LAUNCH }, { area: 0 }))).toEqual([]);
    });

    it('AC-5: a strike with area 0 and no launch (and no hits by size) still fails', () => {
      expect(problemsOf(shape({ ...strike, launch: null }, { area: 0 })).length).toBeGreaterThan(0);
    });

    it('AC-5: launch on a skill that is not a strike fails', () => {
      expect(problemsOf(shape({ kind: 'line', launch: LAUNCH })).length).toBeGreaterThan(0);
    });

    it('AC-5: launchAdd on a skill without launch fails; with launch it passes', () => {
      const upgrades = [{ launchAdd: 40 }];
      expect(problemsOf(shape({ ...strike, launch: null, upgrades })).length).toBeGreaterThan(0);
      expect(problemsOf(shape({ ...strike, launch: LAUNCH, upgrades }, { area: 0 }))).toEqual([]);
    });
  });

  describe('cooldown 0 only for a proc skill', () => {
    it('AC-5: a projectile with cooldown 0 fails', () => {
      expect(problemsOf(shape({ kind: 'projectile' }, { cooldownMs: 0 })).length).toBeGreaterThan(
        0,
      );
    });

    it('AC-5: a negative cooldown fails for any kind', () => {
      expect(problemsOf(shape({ kind: 'cone' }, { cooldownMs: -1 })).length).toBeGreaterThan(0);
    });
  });
});
