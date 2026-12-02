import { describe, expect, it } from 'vitest';
import { MAX_COOLDOWN_REDUCTION, SKILLS, type SkillDef } from '../../../src/data/skills';
import {
  PASSIVE_MAX_LEVEL,
  PASSIVE_PER_LEVEL,
  PECO_SPEAR_RANGE_PER_LEVEL,
} from '../../../src/data/passives';
import {
  passiveSkillModifiers,
  statModifiers,
  type PassiveLevels,
} from '../../../src/progression/rules/passives';
import { scaledCooldown, scaledDamage } from '../../../src/skills/rules/skillMath';
import {
  levelStats,
  matchesFilter,
  skillStats,
  type StatLimits,
  type StatModifier,
} from '../../../src/skills/rules/skillStats';

// Phase 9 (docs/skills-plan.md §3.3): the tag-based stat modifier pipeline.

const LIMITS: StatLimits = { maxCooldownReduction: MAX_COOLDOWN_REDUCTION };
const ALL_SKILLS: readonly SkillDef[] = Object.values(SKILLS);

/** A modifier with only the given fields set (add 0, bonus 0, filter {} by default). */
function modifier(fields: Partial<StatModifier> & Pick<StatModifier, 'stat'>): StatModifier {
  return { filter: {}, add: 0, bonus: 0, ...fields };
}

describe('matchesFilter', () => {
  it('an empty filter matches every skill', () => {
    for (const skill of ALL_SKILLS) expect(matchesFilter(skill, {})).toBe(true);
  });

  it('matches by kind, damage type, element and family', () => {
    expect(matchesFilter(SKILLS.sight, { kind: 'orbit' })).toBe(true);
    expect(matchesFilter(SKILLS.fireBolt, { kind: 'orbit' })).toBe(false);
    expect(matchesFilter(SKILLS.magnumBreak, { damageType: 'physical' })).toBe(true);
    expect(matchesFilter(SKILLS.fireBolt, { damageType: 'physical' })).toBe(false);
    expect(matchesFilter(SKILLS.fireBolt, { element: 'fire' })).toBe(true);
    expect(matchesFilter(SKILLS.fireBolt, { element: 'water' })).toBe(false);
    expect(matchesFilter(SKILLS.fireBolt, { family: 'bolt' })).toBe(true);
    expect(matchesFilter(SKILLS.sight, { family: 'bolt' })).toBe(false);
  });

  it('every field that is set must match (all of them, not any)', () => {
    expect(matchesFilter(SKILLS.fireBolt, { damageType: 'magic', family: 'bolt' })).toBe(true);
    expect(matchesFilter(SKILLS.sight, { damageType: 'magic', family: 'bolt' })).toBe(false);
    expect(matchesFilter(SKILLS.fireBolt, { kind: 'projectile', element: 'water' })).toBe(false);
  });

  it('a skill with no damage type matches no damage-type filter', () => {
    const debuff = {
      kind: 'nova' as const,
      tags: { damageType: null, element: 'neutral' as const, families: [] },
    };
    expect(matchesFilter(debuff, { damageType: 'physical' })).toBe(false);
    expect(matchesFilter(debuff, { damageType: 'magic' })).toBe(false);
    expect(matchesFilter(debuff, {})).toBe(true);
  });
});

describe('skillStats: no modifiers', () => {
  it('equals the level stats of every skill at every level', () => {
    for (const skill of ALL_SKILLS) {
      for (let level = 1; level <= skill.upgrades.length + 1; level++) {
        expect(skillStats(skill, level, [], LIMITS)).toEqual(
          levelStats(skill.base, skill.upgrades, level),
        );
      }
    }
  });

  it('throws RangeError for a level outside the skill range', () => {
    expect(() => skillStats(SKILLS.fireBolt, 0, [], LIMITS)).toThrow(RangeError);
    expect(() => skillStats(SKILLS.fireBolt, 6, [], LIMITS)).toThrow(RangeError);
  });
});

describe('skillStats: tag filtering', () => {
  it('a physical damage bonus changes Magnum Break only', () => {
    const physical = [modifier({ stat: 'damage', filter: { damageType: 'physical' }, bonus: 0.5 })];
    expect(skillStats(SKILLS.magnumBreak, 1, physical, LIMITS).damage).toBe(18);
    expect(skillStats(SKILLS.fireBolt, 1, physical, LIMITS).damage).toBe(10);
    expect(skillStats(SKILLS.sight, 1, physical, LIMITS).damage).toBe(8);
  });

  it('a bolt-family count add changes Fire Bolt only', () => {
    const bolts = [modifier({ stat: 'count', filter: { family: 'bolt' }, add: 1 })];
    expect(skillStats(SKILLS.fireBolt, 1, bolts, LIMITS).count).toBe(2);
    expect(skillStats(SKILLS.sight, 1, bolts, LIMITS).count).toBe(1);
  });

  it('a projectile speed bonus leaves the orbit turn speed alone', () => {
    const projectileSpeed = [
      modifier({ stat: 'speed', filter: { kind: 'projectile' }, bonus: 0.25 }),
    ];
    expect(skillStats(SKILLS.fireBolt, 1, projectileSpeed, LIMITS).speed).toBe(500);
    expect(skillStats(SKILLS.sight, 1, projectileSpeed, LIMITS).speed).toBe(180);
  });

  it('a modifier changes only its own stat', () => {
    const rangeOnly = [modifier({ stat: 'range', add: 10 })];
    const stats = skillStats(SKILLS.fireBolt, 1, rangeOnly, LIMITS);
    expect(stats).toEqual({
      ...levelStats(SKILLS.fireBolt.base, SKILLS.fireBolt.upgrades, 1),
      range: 410,
    });
  });
});

describe('skillStats: stacking order', () => {
  it('flat adds come before bonuses: (10 + 5) x 1.5 = 22.5', () => {
    const mods = [modifier({ stat: 'damage', bonus: 0.5 }), modifier({ stat: 'damage', add: 5 })];
    expect(skillStats(SKILLS.fireBolt, 1, mods, LIMITS).damage).toBe(22.5);
  });

  it('bonuses add up instead of multiplying: +50 % and +25 % make x1.75', () => {
    const mods = [
      modifier({ stat: 'damage', bonus: 0.5 }),
      modifier({ stat: 'damage', bonus: 0.25 }),
    ];
    expect(skillStats(SKILLS.fireBolt, 1, mods, LIMITS).damage).toBe(17.5);
  });

  it('the order of the modifiers does not change the result', () => {
    const mods = [
      modifier({ stat: 'damage', bonus: 0.5 }),
      modifier({ stat: 'damage', add: 2 }),
      modifier({ stat: 'cooldownMs', bonus: -0.25 }),
      modifier({ stat: 'range', add: 20, bonus: 0.25 }),
    ];
    const reversed = [...mods].reverse();
    for (const skill of ALL_SKILLS) {
      const level = Math.min(3, skill.upgrades.length + 1); // Sonic Wave has max level 1
      expect(skillStats(skill, level, reversed, LIMITS)).toEqual(
        skillStats(skill, level, mods, LIMITS),
      );
    }
  });

  it('modifiers apply on top of the level upgrades (Fire Bolt L3 = 15 damage, +1 add = 16)', () => {
    const mods = [modifier({ stat: 'damage', add: 1 })];
    expect(skillStats(SKILLS.fireBolt, 3, mods, LIMITS).damage).toBe(16);
  });
});

describe('skillStats: limits and errors', () => {
  it('caps the total cooldown reduction at maxCooldownReduction (800 ms at -90 % gives 200 ms)', () => {
    const mods = [modifier({ stat: 'cooldownMs', bonus: -0.9 })];
    expect(skillStats(SKILLS.fireBolt, 1, mods, LIMITS).cooldownMs).toBe(200);
  });

  it('a reduction below the cap is applied as is (800 ms at -40 % gives 480 ms)', () => {
    const mods = [modifier({ stat: 'cooldownMs', bonus: -0.4 })];
    expect(skillStats(SKILLS.fireBolt, 1, mods, LIMITS).cooldownMs).toBeCloseTo(480, 9);
  });

  it('a net positive cooldown bonus or a negative damage bonus is a RangeError', () => {
    const slower = [modifier({ stat: 'cooldownMs', bonus: 0.1 })];
    const weaker = [modifier({ stat: 'damage', bonus: -0.1 })];
    expect(() => skillStats(SKILLS.fireBolt, 1, slower, LIMITS)).toThrow(RangeError);
    expect(() => skillStats(SKILLS.fireBolt, 1, weaker, LIMITS)).toThrow(RangeError);
  });

  it('a negative or non-finite count, pierce, speed or range is a RangeError', () => {
    expect(() =>
      skillStats(SKILLS.fireBolt, 1, [modifier({ stat: 'count', add: -2 })], LIMITS),
    ).toThrow(RangeError);
    expect(() =>
      skillStats(SKILLS.fireBolt, 1, [modifier({ stat: 'range', bonus: -2 })], LIMITS),
    ).toThrow(RangeError);
    expect(() =>
      skillStats(SKILLS.fireBolt, 1, [modifier({ stat: 'speed', add: Number.NaN })], LIMITS),
    ).toThrow(RangeError);
  });

  it('an invalid maxCooldownReduction is a RangeError', () => {
    for (const maxCooldownReduction of [-0.1, 1, Number.NaN]) {
      expect(() => skillStats(SKILLS.fireBolt, 1, [], { maxCooldownReduction })).toThrow(
        RangeError,
      );
    }
  });
});

describe('skillStats: passives give the same numbers as before the pipeline', () => {
  it('every Might x Haste level pair, every skill and level: damage and cooldown equal bit for bit', () => {
    for (let might = 0; might <= PASSIVE_MAX_LEVEL; might++) {
      for (let haste = 0; haste <= PASSIVE_MAX_LEVEL; haste++) {
        const levels: PassiveLevels = {
          swiftness: 0,
          might,
          haste,
          magnet: 0,
          swordMastery: 0,
          hpRecovery: 0,
          spearMastery: 0,
          pecoPecoRide: 0,
          twoHandQuicken: 0,
        };
        const passives = statModifiers(
          levels,
          PASSIVE_PER_LEVEL,
          PASSIVE_MAX_LEVEL,
          PECO_SPEAR_RANGE_PER_LEVEL,
        );
        const modifiers = passiveSkillModifiers(passives);
        for (const skill of ALL_SKILLS) {
          for (let level = 1; level <= skill.upgrades.length + 1; level++) {
            const atLevel = levelStats(skill.base, skill.upgrades, level);
            const stats = skillStats(skill, level, modifiers, LIMITS);
            expect(stats.damage).toBe(scaledDamage(atLevel.damage, passives.damageBonus));
            expect(stats.cooldownMs).toBe(
              scaledCooldown(atLevel.cooldownMs, passives.cooldownReduction),
            );
            expect(stats.count).toBe(atLevel.count);
            expect(stats.speed).toBe(atLevel.speed);
            expect(stats.range).toBe(atLevel.range);
            expect(stats.pierce).toBe(atLevel.pierce);
          }
        }
      }
    }
  });
});

describe('skillStats: review fixes (phase 9 K5)', () => {
  it('flat cooldown adds cannot go below the cap floor (800 ms: -700 and -800 both give 200 ms)', () => {
    for (const add of [-700, -800]) {
      const mods = [modifier({ stat: 'cooldownMs', add })];
      expect(skillStats(SKILLS.fireBolt, 1, mods, LIMITS).cooldownMs).toBe(200);
    }
  });

  it('a flat cooldown add below zero is a RangeError', () => {
    const mods = [modifier({ stat: 'cooldownMs', add: -900 })];
    expect(() => skillStats(SKILLS.fireBolt, 1, mods, LIMITS)).toThrow(RangeError);
  });

  it('count and pierce round down after bonuses (whole blades, projectiles and hits)', () => {
    const half = [
      modifier({ stat: 'count', bonus: 0.5 }),
      modifier({ stat: 'pierce', bonus: 0.5 }),
    ];
    expect(skillStats(SKILLS.sight, 1, half, LIMITS).count).toBe(1);
    const topBolt = skillStats(SKILLS.fireBolt, 5, half, LIMITS);
    expect(topBolt.count).toBe(4);
    expect(topBolt.pierce).toBe(3);
  });

  it('a count below 1 is a RangeError', () => {
    const mods = [modifier({ stat: 'count', add: -1 })];
    expect(() => skillStats(SKILLS.sight, 1, mods, LIMITS)).toThrow(RangeError);
  });
});
