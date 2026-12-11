import { describe, expect, it } from 'vitest';
import { BOSSES, BOSS_NAMES, BOSS_VIEW } from '../../../src/data/bosses';
import { ENEMIES } from '../../../src/data/enemies';
import { MAGIC_SKILL_IDS, SKILLS } from '../../../src/data/skills';
import { STAGES } from '../../../src/data/stages';

// Slice 16 (docs/slices/16-boss-engine-golden-thief-bug.md) AC-1: boss data and its validation.

const MAX_SKILLS_PER_BOSS = 8; // the brain's typed arrays hold 8 skills
const MIN_DAMAGING_TELEGRAPH_MS = 700; // bosses.md section 2 fairness rule

describe('AC-1: boss data validation', () => {
  it('AC-1: every damaging skill has a telegraph of at least 700 ms', () => {
    for (const [bossId, def] of Object.entries(BOSSES)) {
      for (const skill of def.skills) {
        if (skill.damaging) {
          expect(skill.telegraphMs, `${bossId}.${skill.id}`).toBeGreaterThanOrEqual(
            MIN_DAMAGING_TELEGRAPH_MS,
          );
        }
      }
    }
  });

  it('AC-1: every cooldown is above 0 except on once-per-fight skills', () => {
    for (const [bossId, def] of Object.entries(BOSSES)) {
      for (const skill of def.skills) {
        if (!skill.once) expect(skill.cooldownMs, `${bossId}.${skill.id}`).toBeGreaterThan(0);
      }
    }
  });

  it('AC-1: a boss has at most 8 skills and unique skill ids', () => {
    for (const [bossId, def] of Object.entries(BOSSES)) {
      expect(def.skills.length, bossId).toBeLessThanOrEqual(MAX_SKILLS_PER_BOSS);
      expect(new Set(def.skills.map((skill) => skill.id)).size, bossId).toBe(def.skills.length);
    }
  });

  it('AC-1: every boss id with skills is a role-boss enemy', () => {
    for (const bossId of Object.keys(BOSSES)) {
      const enemy = ENEMIES[bossId as keyof typeof ENEMIES];
      expect(enemy, bossId).toBeDefined();
      expect(enemy.role, bossId).toBe('boss');
    }
  });

  it('AC-1: every stage bossId is a role-boss enemy', () => {
    for (const stage of STAGES) {
      expect(ENEMIES[stage.bossId].role, stage.id).toBe('boss');
    }
  });

  it('AC-1: the boss camera view is 960 x 540', () => {
    expect(BOSS_VIEW).toEqual({ widthPx: 960, heightPx: 540 });
  });
});

describe('AC-1: Golden Thief Bug data', () => {
  const gtb = BOSSES.goldenThiefBug!;
  const skill = (id: string) => gtb.skills.find((entry) => entry.id === id)!;

  it('AC-1: the enemy is a role-boss with HP 800, speed 75, contact 30, radius 40, no XP', () => {
    const def = ENEMIES.goldenThiefBug;
    expect(def.role).toBe('boss');
    expect([def.hp, def.speed, def.contactDamage, def.radius]).toEqual([800, 75, 30, 40]);
    expect(def.xp).toBe(0);
  });

  it('AC-1: stage 1 boss is goldenThiefBug, the placeholder stage 2 keeps the MVP boss without skills', () => {
    expect(STAGES[0]!.bossId).toBe('goldenThiefBug');
    expect(STAGES[1]!.bossId).toBe('boss');
    expect(BOSSES.boss).toBeUndefined();
  });

  it('AC-1: five skills in priority order Power Up, Golden Shell, Fire Wall, Summon Brood, Golden Rush (slice 16b adds Fire Wall)', () => {
    expect(gtb.skills.map((entry) => entry.id)).toEqual([
      'powerUp',
      'goldenShell',
      'fireWall',
      'summonBrood',
      'goldenRush',
    ]);
  });

  it('AC-1: Fire Wall numbers (slice 16b)', () => {
    expect(skill('fireWall')).toMatchObject({
      kind: 'wall',
      telegraphMs: 900,
      recoverMs: 300,
      cooldownMs: 10000,
      firstUseMs: 0,
      minPhase: 2,
      once: false,
      damaging: true,
      walksDuringTelegraph: false,
      aheadPx: 120,
      lengthPx: 200,
      thicknessPx: 24,
      lifetimeMs: 3000,
      burnMs: 3000,
      burnPerTick: 4,
    });
  });

  it('AC-1: Fire Wall has a telegraph of at least 700 ms (fairness rule) and the 7000 ms phase 2 cooldown', () => {
    const fireWall = skill('fireWall');
    expect(fireWall.telegraphMs).toBeGreaterThanOrEqual(MIN_DAMAGING_TELEGRAPH_MS);
    expect(Math.round(fireWall.cooldownMs * gtb.phase2CooldownFactor)).toBe(7000);
  });

  it('AC-1: phase 2 at 50 % HP with cooldowns x0.7', () => {
    expect(gtb.phase2HpFraction).toBe(0.5);
    expect(gtb.phase2CooldownFactor).toBe(0.7);
  });

  it('AC-1: Golden Rush numbers', () => {
    expect(skill('goldenRush')).toMatchObject({
      kind: 'charge',
      telegraphMs: 900,
      recoverMs: 600,
      cooldownMs: 6000,
      firstUseMs: 3000,
      damaging: true,
      minRangePx: 120,
      maxRangePx: 450,
      dashPx: 300,
      dashMs: 500,
      widthPx: 80,
      damage: 25,
    });
  });

  it('AC-1: Golden Shell numbers', () => {
    expect(skill('goldenShell')).toMatchObject({
      kind: 'self',
      effect: 'shell',
      telegraphMs: 500,
      cooldownMs: 15000,
      firstUseMs: 8000,
      durationMs: 3000,
      magicDamageFactor: 0.25,
      damaging: false,
      walksDuringTelegraph: true,
    });
  });

  it('AC-1: Summon Brood numbers', () => {
    expect(skill('summonBrood')).toMatchObject({
      kind: 'summon',
      enemyId: 'thiefBug',
      telegraphMs: 500,
      recoverMs: 300,
      cooldownMs: 12000,
      firstUseMs: 5000,
      count: 6,
      circleRadiusPx: 90,
      maxSummonedAlive: 18,
      damaging: false,
    });
  });

  it('AC-1: Power Up is a once-per-fight phase 2 self skill, +25 % speed', () => {
    expect(skill('powerUp')).toMatchObject({
      kind: 'self',
      effect: 'powerUp',
      minPhase: 2,
      once: true,
      telegraphMs: 500,
      speedFactor: 1.25,
      damaging: false,
      walksDuringTelegraph: true,
    });
  });
});

describe('AC-3: magic skill ids (shell check)', () => {
  it('AC-3: MAGIC_SKILL_IDS holds exactly the skills tagged magic', () => {
    const expected = Object.values(SKILLS)
      .filter((skillDef) => skillDef.tags.damageType === 'magic')
      .map((skillDef) => skillDef.id)
      .sort();
    expect([...MAGIC_SKILL_IDS].sort()).toEqual(expected);
    expect(MAGIC_SKILL_IDS.has('fireBolt')).toBe(true);
    expect(MAGIC_SKILL_IDS.has('bash')).toBe(false);
  });
});

describe('AC-5: boss names (slice 16c)', () => {
  it('AC-5: every stage bossId has a non-empty name in BOSS_NAMES', () => {
    for (const stage of STAGES) {
      expect(BOSS_NAMES[stage.bossId]?.length ?? 0, stage.id).toBeGreaterThan(0);
    }
  });

  it('AC-5: the Golden Thief Bug is named "Golden Thief Bug"', () => {
    expect(BOSS_NAMES['goldenThiefBug']).toBe('Golden Thief Bug');
  });
});
