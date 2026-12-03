import { describe, expect, it } from 'vitest';
import {
  MAX_BUFF_SKILLS,
  MAX_COOLDOWN_REDUCTION,
  MAX_NOVA_SKILLS,
  MAX_SKILLS_OF_KIND,
  MAX_TIMED_BONUS_SKILLS,
  NOVA_RING_START_FRACTION,
  SKILLS,
} from '../../../src/data/skills';
import { ELEMENT_PALETTE } from '../../../src/data/elements';
import { levelStats, skillStats } from '../../../src/skills/rules/skillStats';
import {
  BUFF_AURA_TEXTURE_KEYS,
  NOVA_TEXTURE_KEYS,
  TEXTURE_KEYS,
} from '../../../src/shared/textureKeys';
import { skillDataProblems } from '../../../src/skills/rules/skillValidation';

// Slice 17 AC-1: data of Provoke, Endure and the changed Magnum Break.

const LIMITS = { maxCooldownReduction: MAX_COOLDOWN_REDUCTION };
const stats = (id: 'provoke' | 'endure' | 'magnumBreak', level: number) =>
  skillStats(SKILLS[id], level, [], LIMITS);

describe('Provoke data', () => {
  it('AC-1: is a nova with no damage type, neutral element and no family', () => {
    const provoke = SKILLS.provoke;
    expect(provoke.id).toBe('provoke');
    expect(provoke.kind).toBe('nova');
    expect(provoke.name).toBe('Provoke');
    expect(provoke.tags).toEqual({ damageType: null, element: 'neutral', families: [] });
    expect(provoke.base.damage).toBe(0);
    expect(provoke.upgrades).toHaveLength(4);
    expect(provoke.requires).toEqual([]);
  });

  it('AC-1: has the Provoke mark red 0xe02a2a and the card description', () => {
    expect(SKILLS.provoke.color).toBe(0xe02a2a);
    expect(SKILLS.provoke.description).toBe(
      'Every 6 s, marks and pulls enemies within 150 px: +15% damage taken',
    );
  });

  it('AC-1: skillStats gives range 150 / 180 / 180 / 180 / 210 and cooldown 6000 at every level', () => {
    const ranges = [150, 180, 180, 180, 210];
    for (let level = 1; level <= 5; level++) {
      expect(stats('provoke', level).range, `L${level} range`).toBeCloseTo(ranges[level - 1]!, 9);
      expect(stats('provoke', level).cooldownMs, `L${level} cooldown`).toBeCloseTo(6000, 9);
      expect(stats('provoke', level).damage, `L${level} damage`).toBe(0);
    }
  });

  it('AC-1: applies vulnerable to every enemy hit (certain) from level 1', () => {
    expect(SKILLS.provoke.statusOnHit).toMatchObject({
      status: 'vulnerable',
      chancePercent: 100,
      durationMs: 3000,
      fromLevel: 1,
    });
    expect(SKILLS.provoke.statusOnHit!.strength).toBeCloseTo(0.15, 9);
  });

  it('AC-3: has no knockback, no self buff, no timed bonus', () => {
    expect(SKILLS.provoke.knockbackPx).toBe(0);
    expect(SKILLS.provoke.selfBuff).toBeNull();
    expect(SKILLS.provoke.timedBonus).toBeNull();
  });
});

describe('Endure data', () => {
  it('AC-1: is a buff with no damage type, neutral element and no family', () => {
    const endure = SKILLS.endure;
    expect(endure.id).toBe('endure');
    expect(endure.kind).toBe('buff');
    expect(endure.name).toBe('Endure');
    expect(endure.tags).toEqual({ damageType: null, element: 'neutral', families: [] });
    expect(endure.base.damage).toBe(0);
    expect(endure.upgrades).toHaveLength(4);
    expect(endure.statusOnHit).toBeNull();
  });

  it('AC-1: has the pale colour 0xfff2b0 and the card description', () => {
    expect(SKILLS.endure.color).toBe(0xfff2b0);
    expect(SKILLS.endure.description).toBe(
      'When hit: -50% contact damage for 2\u00a0s, every 12\u00a0s',
    );
  });

  it('AC-1: self buff is -50% contact damage for 2000 ms, +200 ms invulnerability from level 5', () => {
    expect(SKILLS.endure.selfBuff).toEqual({
      trigger: 'contactHit',
      activeBonus: null,
      pulse: null,
      durationMs: 2000,
      contactDamageCut: 0.5,
      invulnerabilityAddMs: 200,
      invulnerabilityFromLevel: 5,
    });
  });

  it('AC-1: cooldown per level is 12000 / 12000 / 9600 / 9600 / 9600', () => {
    const cooldowns = [12000, 12000, 9600, 9600, 9600];
    for (let level = 1; level <= 5; level++) {
      expect(stats('endure', level).cooldownMs, `L${level}`).toBeCloseTo(cooldowns[level - 1]!, 6);
    }
  });
});

describe('Magnum Break data (slice 17)', () => {
  it('AC-2: keeps its stats and upgrades (12 damage, 2000 ms, 90 px; radius, damage, cooldown, radius plus damage)', () => {
    expect(SKILLS.magnumBreak.base).toEqual({
      damage: 12,
      cooldownMs: 2000,
      count: 1,
      pierce: 0,
      speed: 0,
      range: 90,
      area: 0,
    });
    expect(SKILLS.magnumBreak.upgrades).toEqual([
      { rangeAdd: 15 },
      { damageAdd: 6 },
      { cooldownPercent: -20 },
      { rangeAdd: 15, damageAdd: 6 },
    ]);
    expect(levelStats(SKILLS.magnumBreak.base, SKILLS.magnumBreak.upgrades, 5).range).toBe(120);
  });

  it('AC-2: knocks back 40 px and uses the flame burst look', () => {
    expect(SKILLS.magnumBreak.knockbackPx).toBe(40);
    expect(SKILLS.magnumBreak.look).toBe('flameBurst');
  });

  it('AC-2: burns every enemy hit for 3000 ms at 2 per tick from level 5 (certain)', () => {
    expect(SKILLS.magnumBreak.statusOnHit).toEqual({
      status: 'burn',
      chancePercent: 100,
      durationMs: 3000,
      strength: 2,
      fromLevel: 5,
    });
  });

  it('AC-2: grants +20% damage to physical skills for half its cooldown, with a fire glow', () => {
    expect(SKILLS.magnumBreak.timedBonus).toEqual({
      stat: 'damage',
      filter: { damageType: 'physical' },
      bonus: 0.2,
      cooldownFraction: 0.5,
      glowColor: ELEMENT_PALETTE.fire.main,
    });
  });

  it('AC-2: its ring texture radius is 64 and the ring starts at 30% of full size', () => {
    expect(SKILLS.magnumBreak.radius).toBe(64);
    expect(NOVA_RING_START_FRACTION).toBe(0.3);
  });
});

describe('the other skills gain the new fields with neutral values', () => {
  it('AC-1: Bash, Fire Bolt and Sight have no knockback, no self buff, no timed bonus and a plain look', () => {
    for (const id of ['bash', 'fireBolt', 'sight', 'provoke', 'endure'] as const) {
      expect(SKILLS[id].knockbackPx, id).toBe(0);
      expect(SKILLS[id].timedBonus, id).toBeNull();
    }
    // Provoke's look became 'filledRing' in slice 17b (owner-approved; asserted in skillVisualsData.test.ts).
    // Slice 42b2 (owner request): Bash's look is now 'chop'.
    expect(SKILLS.bash.look).toBe('chop');
    for (const id of ['fireBolt', 'sight', 'endure'] as const) {
      expect(SKILLS[id].look, id).toBe('plain');
    }
    for (const id of ['bash', 'fireBolt', 'sight', 'magnumBreak', 'provoke'] as const) {
      expect(SKILLS[id].selfBuff, id).toBeNull();
    }
  });

  // Slice 19e (owner-approved invariant change, not a weakening): Ignition Break inherits Magnum
  // Break's timed bonus and Frenzy joins Endure as a self buff. At most one of each pair is owned.
  it('AC-1: only Magnum Break and Ignition Break have a timed bonus, only Endure and Frenzy have a self buff', () => {
    const withBonus = Object.values(SKILLS).filter((def) => def.timedBonus !== null);
    expect(withBonus.map((def) => def.id).sort()).toEqual(['ignitionBreak', 'magnumBreak']);
    const withBuff = Object.values(SKILLS).filter((def) => def.selfBuff !== null);
    expect(withBuff.map((def) => def.id).sort()).toEqual(['endure', 'frenzy']);
  });

  it('AC-1: the damage type is null exactly when the base damage is 0', () => {
    for (const def of Object.values(SKILLS)) {
      expect(def.tags.damageType === null, def.id).toBe(def.base.damage === 0);
    }
  });

  it('AC-1: the whole table passes skillDataProblems', () => {
    expect(skillDataProblems(Object.values(SKILLS))).toEqual([]);
  });
});

describe('limits and texture keys', () => {
  it('AC-1: six buff skills at most, one timed bonus source, nova limit unchanged', () => {
    expect(MAX_BUFF_SKILLS).toBe(6);
    expect(MAX_SKILLS_OF_KIND.buff).toBe(6);
    expect(MAX_TIMED_BONUS_SKILLS).toBe(1);
    expect(MAX_NOVA_SKILLS).toBe(6);
  });

  it('AC-3: every nova skill has its own ring texture key (Provoke and Magnum Break differ)', () => {
    expect(NOVA_TEXTURE_KEYS.magnumBreak).toBe('nova-magnumBreak');
    expect(NOVA_TEXTURE_KEYS.provoke).toBe('nova-provoke');
    expect(NOVA_TEXTURE_KEYS.provoke).not.toBe(NOVA_TEXTURE_KEYS.magnumBreak);
  });

  it('AC-4: Endure has an aura texture key and the bonus glow has one key', () => {
    expect(BUFF_AURA_TEXTURE_KEYS.endure).toBe('aura-endure');
    expect(TEXTURE_KEYS.bonusGlow).toBe('bonus-glow');
  });
});

describe('Regression (slice 17 QA): card descriptions', () => {
  it('Regression (slice 17 QA): Endure keeps number and unit together with a no-break space ("2 s", "12 s")', () => {
    const text = SKILLS.endure.description;
    expect(text).toContain('2\u00a0s');
    expect(text).toContain('12\u00a0s');
    // No plain "digit space s" left that a line break could split.
    expect(text).not.toMatch(/\d s/);
  });

  it('Regression (slice 17 QA): the Magnum Break new-card text mentions the knockback and the +20% fire bonus', () => {
    const text = SKILLS.magnumBreak.description;
    expect(text.toLowerCase()).toContain('knock');
    expect(text).toContain('+20%');
  });
});
