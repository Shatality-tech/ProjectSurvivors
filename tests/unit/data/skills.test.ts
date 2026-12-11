import { describe, expect, it } from 'vitest';
import {
  MAX_PIERCE,
  MAX_SKILLS_OF_KIND,
  MAX_STRIKE_SKILLS,
  STRIKE_CHOP_END_RISE_PX,
  STRIKE_CHOP_MS,
  STRIKE_CHOP_START_RISE_PX,
  STRIKE_FLASH_MS,
  isSkillId,
  PUNISH_SKILL_IDS,
  MAX_PROJECTILE_COUNT,
  STARTING_SKILL,
  SKILLS,
  type SkillId,
} from '../../../src/data/skills';
import { levelStats } from '../../../src/skills/rules/skillStats';
import { skillDataProblems } from '../../../src/skills/rules/skillValidation';
import { GEM } from '../../../src/data/gems';
import { ENEMIES } from '../../../src/data/enemies';
import { PLAYER, PLAYER_COLOR } from '../../../src/data/player';
import { WORLD } from '../../../src/data/world';

describe('skill data: kind, tags, requires (phase 9)', () => {
  it('the skill table has no tag or requires problems', () => {
    expect(skillDataProblems(Object.values(SKILLS))).toEqual([]);
  });

  it('the three skills keep their kinds and carry their RO tags', () => {
    expect(SKILLS.fireBolt.kind).toBe('projectile');
    expect(SKILLS.fireBolt.tags).toEqual({
      damageType: 'magic',
      element: 'fire',
      families: ['bolt'],
    });
    expect(SKILLS.sight.kind).toBe('orbit');
    expect(SKILLS.sight.tags).toEqual({ damageType: 'magic', element: 'fire', families: [] });
    expect(SKILLS.magnumBreak.kind).toBe('nova');
    expect(SKILLS.magnumBreak.tags).toEqual({
      damageType: 'physical',
      element: 'fire',
      families: ['melee'],
    });
  });

  it('no skill has prerequisites yet', () => {
    for (const def of Object.values(SKILLS)) {
      expect(def.requires).toEqual([]);
    }
  });
});

describe('skill data', () => {
  it('AC-1: bolt exists, id matches key, has 4 upgrades (5 levels) and is the starting skill', () => {
    expect(SKILLS.fireBolt.id).toBe('fireBolt');
    expect(SKILLS.fireBolt.upgrades).toHaveLength(4);
    expect(STARTING_SKILL).toBe('fireBolt');
  });
  it('AC-1: bolt base numbers match design-numbers (L1)', () => {
    expect(SKILLS.fireBolt.base).toEqual({
      damage: 10,
      cooldownMs: 800,
      count: 1,
      pierce: 1,
      speed: 400,
      range: 400,
      area: 0,
    });
  });
  // Colour changed from cyan 0x5ad1ff to orange by the owner in slice 11 (Fireball, AC-8).
  it('AC-1: bolt projectile radius is 4 and colour is orange 0xff8a2a', () => {
    expect(SKILLS.fireBolt.radius).toBe(4);
    expect(SKILLS.fireBolt.color).toBe(0xff8a2a);
  });
  it('AC-1: every skill def has a numeric colour and a positive radius', () => {
    for (const def of Object.values(SKILLS)) {
      expect(Number.isInteger(def.color)).toBe(true);
      expect(def.radius).toBeGreaterThan(0);
    }
  });
  it('AC-1: skill colours are distinct from each other', () => {
    const ids = Object.keys(SKILLS) as SkillId[];
    const colors = ids.map((id) => SKILLS[id].color);
    expect(new Set(colors).size).toBe(colors.length);
  });
  it('AC-1: skill colours are distinct from every enemy colour and from the player colour', () => {
    const enemyColors = Object.values(ENEMIES).map((enemy) => enemy.color);
    for (const def of Object.values(SKILLS)) {
      expect(enemyColors).not.toContain(def.color);
      expect(def.color).not.toBe(PLAYER_COLOR);
    }
  });
  it('AC-2: gem colour is 0x5ce1ff and distinct from player, enemies and skills', () => {
    expect(GEM.color).toBe(0x5ce1ff);
    expect(GEM.color).not.toBe(PLAYER_COLOR);
    expect(Object.values(ENEMIES).map((enemy) => enemy.color)).not.toContain(GEM.color);
    expect(Object.values(SKILLS).map((def) => def.color)).not.toContain(GEM.color);
  });
  it('AC-2: gem radius 5 px and speed 300 px/s; pickup radius 100 px; gem pool 200', () => {
    expect(GEM.radius).toBe(5);
    expect(GEM.speed).toBe(300);
    expect(PLAYER.gemPickupRadius).toBe(100);
    expect(WORLD.gemPoolSize).toBe(200);
  });
  it('AC-2: every skill stays within MAX_PIERCE and MAX_PROJECTILE_COUNT at its max level', () => {
    expect(MAX_PIERCE).toBe(8);
    expect(MAX_PROJECTILE_COUNT).toBe(8);
    for (const def of Object.values(SKILLS)) {
      const maxLevel = def.upgrades.length + 1;
      const stats = levelStats(def.base, def.upgrades, maxLevel);
      expect(stats.pierce).toBeLessThanOrEqual(MAX_PIERCE);
      expect(stats.count).toBeLessThanOrEqual(MAX_PROJECTILE_COUNT);
    }
  });
  it('AC-6: bolt at level 5 has count 3 and pierce 2; level 2 has count 2', () => {
    const upgrades = SKILLS.fireBolt.upgrades;
    expect(levelStats(SKILLS.fireBolt.base, upgrades, 2).count).toBe(2);
    const top = levelStats(SKILLS.fireBolt.base, upgrades, 5);
    expect(top.count).toBe(3);
    expect(top.pierce).toBe(2);
    expect(top.damage).toBe(15);
    expect(top.cooldownMs).toBeCloseTo(640);
  });
  it('AC-1: player colour is 0xe8d36a', () => {
    expect(PLAYER_COLOR).toBe(0xe8d36a);
  });
});

describe('enemy colours and sizes', () => {
  it('AC-1: enemy colours are distinct from each other and from the player colour', () => {
    const colors = Object.values(ENEMIES).map((enemy) => enemy.color);
    expect(new Set(colors).size).toBe(colors.length);
    expect(colors).not.toContain(PLAYER_COLOR);
  });
  it('AC-1: enemy radius grows with strength: swarmer < walker < brute < boss', () => {
    expect(ENEMIES.swarmer.radius).toBe(10);
    expect(ENEMIES.walker.radius).toBe(14);
    expect(ENEMIES.brute.radius).toBe(22);
    expect(ENEMIES.boss.radius).toBe(40);
    expect(ENEMIES.swarmer.radius).toBeLessThan(ENEMIES.walker.radius);
    expect(ENEMIES.walker.radius).toBeLessThan(ENEMIES.brute.radius);
    expect(ENEMIES.brute.radius).toBeLessThan(ENEMIES.boss.radius);
  });
});

describe('world data', () => {
  it('AC-1: projectile pool is 100 (bench 200)', () => {
    expect(WORLD.projectilePoolSize).toBe(100);
    expect(WORLD.benchProjectilePoolSize).toBe(200);
  });
});

describe('skill data: Bash (slice 16)', () => {
  it('AC-1: SKILLS.bash passes skillDataProblems, alone and with the other skills', () => {
    expect(skillDataProblems([SKILLS.bash])).toEqual([]);
    expect(skillDataProblems(Object.values(SKILLS))).toEqual([]);
  });

  it('AC-1: bash is a strike skill with physical / neutral / melee tags and no prerequisites', () => {
    expect(SKILLS.bash.id).toBe('bash');
    expect(SKILLS.bash.kind).toBe('strike');
    expect(SKILLS.bash.name).toBe('Bash');
    expect(SKILLS.bash.tags).toEqual({
      damageType: 'physical',
      element: 'neutral',
      families: ['melee'],
    });
    expect(SKILLS.bash.requires).toEqual([]);
  });

  it('AC-1: bash base numbers match design-numbers section 14 (L1: 20 dmg, 1000 ms, reach 110, splash 30)', () => {
    expect(SKILLS.bash.base).toEqual({
      damage: 20,
      cooldownMs: 1000,
      count: 1,
      pierce: 0,
      speed: 0,
      range: 110,
      area: 30,
    });
  });

  it('AC-1: bash has 4 upgrades (damage, cooldown, splash, damage) and Fatal Blow from level 5', () => {
    expect(SKILLS.bash.upgrades).toEqual([
      { damageAdd: 6 },
      { cooldownPercent: -20 },
      { areaAdd: 15 },
      { damageAdd: 8 },
    ]);
    expect(SKILLS.bash.statusOnHit).toEqual({
      status: 'stun',
      chancePercent: 25,
      durationMs: 1000,
      strength: 0,
      fromLevel: 5,
    });
  });

  it('AC-1: bash colour is white-orange 0xffd9a0 and its labels name hit, reach and splash', () => {
    expect(SKILLS.bash.color).toBe(0xffd9a0);
    expect(SKILLS.bash.labels).toEqual({
      count: 'hit',
      range: 'reach',
      speed: 'speed',
      area: 'splash',
    });
  });

  it('AC-1: isSkillId knows bash', () => {
    expect(isSkillId('bash')).toBe(true);
  });

  it('AC-4: only strike, line and cone skills use area (line: the width, cone: the angle); every other skill has base area 0', () => {
    for (const def of Object.values(SKILLS)) {
      if (def.kind === 'strike' || def.kind === 'line') {
        // A strike may have area 0 when it hits by size or launches (Bowling Bash).
        if (def.hitsBySize === null && def.launch === null) {
          expect(def.base.area).toBeGreaterThan(0);
        }
      } else if (def.kind === 'cone') {
        expect(def.base.area).toBeGreaterThan(0); // a cone keeps its angle in degrees in area
        expect(def.base.area).toBeLessThanOrEqual(360);
      } else expect(def.base.area).toBe(0);
    }
  });

  it('AC-4: the flash lasts 150 ms and a player can own 6 strike skills', () => {
    expect(STRIKE_FLASH_MS).toBe(150);
    expect(MAX_STRIKE_SKILLS).toBe(6);
    expect(MAX_SKILLS_OF_KIND.strike).toBe(MAX_STRIKE_SKILLS);
  });

  it('AC-1: the starting skill of the Wizard is still Fire Bolt (STARTING_SKILL kept)', () => {
    expect(STARTING_SKILL).toBe('fireBolt');
  });
});

describe('AC-1: skill call-out flag (slice 42b2, replaces the slice-18 rule)', () => {
  it('AC-1: callOut is true for every skill except Sight', () => {
    const flagged = Object.values(SKILLS)
      .filter((skill) => (skill as { callOut?: boolean }).callOut === true)
      .map((skill) => skill.id)
      .sort();
    const expected = Object.values(SKILLS)
      .map((skill) => skill.id)
      .filter((id) => id !== 'sight')
      .sort();
    expect(flagged).toEqual(expected);
    expect(flagged).toContain('bash');
    expect(flagged).toContain('fireBolt');
  });

  it('AC-1: every skill has a boolean callOut and only Sight (an always-on orbit) is false', () => {
    for (const skill of Object.values(SKILLS)) {
      expect(typeof (skill as { callOut?: unknown }).callOut, skill.id).toBe('boolean');
    }
    expect((SKILLS.sight as { callOut?: boolean }).callOut).toBe(false);
  });
});

describe('AC-4: Bash chop look data (slice 42b2)', () => {
  it('owner request 2026-12-11: Bash swings the sword again (plain look, no chop)', () => {
    expect(SKILLS.bash.look).toBe('plain');
  });

  it('AC-4: chop constants: 100 ms, starts 40 px and ends 8 px above the target', () => {
    expect(STRIKE_CHOP_MS).toBe(100);
    expect(STRIKE_CHOP_START_RISE_PX).toBe(40);
    expect(STRIKE_CHOP_END_RISE_PX).toBe(8);
  });
});

describe('AC-1: Punish skills (slice 16c)', () => {
  it('AC-1: PUNISH_SKILL_IDS equals exactly the 7 skills that can apply no status', () => {
    expect([...PUNISH_SKILL_IDS].sort()).toEqual(
      [
        'counterAttack',
        'deathBound',
        'fireBolt',
        'hundredSpears',
        'pierce',
        'sight',
        'spearBoomerang',
      ].sort(),
    );
  });

  it('AC-1: Bash is not a Punish skill (its stun from level 5 makes it a status skill)', () => {
    expect(PUNISH_SKILL_IDS.has('bash')).toBe(false);
  });
});
