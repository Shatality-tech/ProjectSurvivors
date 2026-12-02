import { describe, expect, it } from 'vitest';
import { MAX_ORBIT_BLADES, NOVA_RING_MS, SKILLS, isSkillId } from '../../../src/data/skills';
import { levelStats, describeSkillUpgrade } from '../../../src/skills/rules/skillStats';
import { UPGRADES, findUpgrade, isUpgradeId } from '../../../src/data/upgrades';
import { PASSIVES } from '../../../src/data/passives';
import { HEAL_ID, pickUpgrades } from '../../../src/progression/rules/upgradePicks';
import { ENEMIES } from '../../../src/data/enemies';
import { GEM } from '../../../src/data/gems';
import { PLAYER_COLOR } from '../../../src/data/player';
import { createRng } from '../../../src/shared/rng';

const orbit = (level: number) => levelStats(SKILLS.sight.base, SKILLS.sight.upgrades, level);
const pulse = (level: number) =>
  levelStats(SKILLS.magnumBreak.base, SKILLS.magnumBreak.upgrades, level);

describe('Orbit stats per level', () => {
  it('AC-1: L1 is 1 blade, 8 damage, radius 70, 180 deg/s, 500 ms re-hit', () => {
    const s = orbit(1);
    expect(s.damage).toBe(8);
    expect(s.count).toBe(1);
    expect(s.range).toBe(70);
    expect(s.speed).toBe(180);
    expect(s.cooldownMs).toBe(500);
  });
  it('AC-1: L2 adds a blade', () => {
    const s = orbit(2);
    expect(s.count).toBe(2);
    expect(s.damage).toBe(8);
    expect(s.range).toBe(70);
  });
  it('AC-1: L3 adds 4 damage', () => {
    const s = orbit(3);
    expect(s.damage).toBe(12);
    expect(s.count).toBe(2);
  });
  it('AC-1: L4 adds a third blade', () => {
    const s = orbit(4);
    expect(s.count).toBe(3);
    expect(s.damage).toBe(12);
    expect(s.range).toBe(70);
    expect(s.speed).toBe(180);
  });
  it('AC-1: L5 has radius 90 and 225 deg/s', () => {
    const s = orbit(5);
    expect(s.range).toBeCloseTo(90, 9);
    expect(s.speed).toBeCloseTo(225, 9);
    expect(s.count).toBe(3);
    expect(s.damage).toBe(12);
  });
  it('AC-1: levels 0 and 6 throw RangeError', () => {
    expect(() => orbit(0)).toThrow(RangeError);
    expect(() => orbit(6)).toThrow(RangeError);
  });
});

describe('Pulse stats per level', () => {
  it('AC-1: L1 is 12 damage, 90 px, 2000 ms', () => {
    const s = pulse(1);
    expect(s.damage).toBe(12);
    expect(s.range).toBe(90);
    expect(s.cooldownMs).toBe(2000);
  });
  it('AC-1: L2 adds 15 px', () => {
    expect(pulse(2).range).toBe(105);
    expect(pulse(2).damage).toBe(12);
  });
  it('AC-1: L3 adds 6 damage', () => {
    expect(pulse(3).damage).toBe(18);
    expect(pulse(3).range).toBe(105);
  });
  it('AC-1: L4 cuts the cooldown by 20%', () => {
    expect(pulse(4).cooldownMs).toBeCloseTo(1600, 6);
  });
  it('AC-1: L5 is 24 damage, 120 px, 1600 ms', () => {
    const s = pulse(5);
    expect(s.damage).toBe(24);
    expect(s.range).toBe(120);
    expect(s.cooldownMs).toBeCloseTo(1600, 6);
  });
  it('AC-1: levels 0 and 6 throw RangeError', () => {
    expect(() => pulse(0)).toThrow(RangeError);
    expect(() => pulse(6)).toThrow(RangeError);
  });
});

describe('skill data (slice 07)', () => {
  it('AC-1: Orbit and Pulse exist with matching ids, kinds and 4 upgrades each', () => {
    expect(SKILLS.sight.id).toBe('sight');
    expect(SKILLS.magnumBreak.id).toBe('magnumBreak');
    expect(SKILLS.fireBolt.kind).toBe('projectile');
    expect(SKILLS.sight.kind).toBe('orbit');
    expect(SKILLS.magnumBreak.kind).toBe('nova');
    expect(SKILLS.sight.upgrades).toHaveLength(4);
    expect(SKILLS.magnumBreak.upgrades).toHaveLength(4);
  });
  it('AC-1: Orbit blade radius 8 and colour 0xe0e6f0; Pulse colour 0xff9f43', () => {
    expect(SKILLS.sight.radius).toBe(8);
    expect(SKILLS.sight.color).toBe(0xe0e6f0);
    expect(SKILLS.magnumBreak.color).toBe(0xff9f43);
  });
  it('AC-1: MAX_ORBIT_BLADES covers Orbit L5 count; NOVA_RING_MS is 250', () => {
    expect(MAX_ORBIT_BLADES).toBeGreaterThanOrEqual(orbit(5).count);
    expect(NOVA_RING_MS).toBe(250);
  });
  it('AC-1: skill colours are distinct from each other, enemies, player and gem', () => {
    const colours = Object.values(SKILLS).map((def) => def.color);
    expect(new Set(colours).size).toBe(colours.length);
    const others = [...Object.values(ENEMIES).map((enemy) => enemy.color), PLAYER_COLOR, GEM.color];
    for (const colour of colours) expect(others).not.toContain(colour);
  });
  it('AC-1: isSkillId accepts own keys only', () => {
    expect(isSkillId('fireBolt')).toBe(true);
    expect(isSkillId('sight')).toBe(true);
    expect(isSkillId('magnumBreak')).toBe(true);
    expect(isSkillId('nope')).toBe(false);
    expect(isSkillId('toString')).toBe(false);
    expect(isSkillId('heal')).toBe(false);
  });
  it('AC-1: every skill has a name, description and count label', () => {
    for (const def of Object.values(SKILLS)) {
      expect(def.name.length).toBeGreaterThan(0);
      expect(def.description.length).toBeGreaterThan(0);
      expect(def.labels.count.length).toBeGreaterThan(0);
    }
  });
});

describe('describeSkillUpgrade with labels', () => {
  // Slice 11 (AC-8): the owner renamed Bolt to Fireball, so its own labels now say "fireball";
  // the default text without labels is unchanged.
  it('AC-1: Bolt text is unchanged without labels and says fireball with its own labels', () => {
    expect(SKILLS.fireBolt.upgrades.map((u) => describeSkillUpgrade(u))).toEqual([
      '+1 bolt',
      '+5 damage',
      '-20% cooldown',
      '+1 bolt, +1 pierce',
    ]);
    expect(
      SKILLS.fireBolt.upgrades.map((u) => describeSkillUpgrade(u, SKILLS.fireBolt.labels)),
    ).toEqual(['+1 fire bolt', '+5 damage', '-20% cooldown', '+1 fire bolt, +1 pierce']);
  });
  it('AC-1: Orbit steps read blade, damage, blade, radius plus turn speed', () => {
    const texts = SKILLS.sight.upgrades.map((u) => describeSkillUpgrade(u, SKILLS.sight.labels));
    expect(texts).toEqual(['+1 blade', '+4 damage', '+1 blade', '+20 px radius, +25% turn speed']);
  });
  it('AC-1: Pulse steps read radius, damage, cooldown, radius plus damage', () => {
    const texts = SKILLS.magnumBreak.upgrades.map((u) =>
      describeSkillUpgrade(u, SKILLS.magnumBreak.labels),
    );
    expect(texts).toEqual([
      '+15 px radius',
      '+6 damage',
      '-20% cooldown',
      '+15 px radius, +6 damage',
    ]);
  });
});

describe('upgrade catalog (slice 07)', () => {
  it('AC-1: 21 entries in catalog order (Bash first, slice 16; Provoke, Endure and the class passives, slice 17)', () => {
    expect(UPGRADES.map((u) => u.id as string)).toEqual([
      'bash',
      'fireBolt',
      'sight',
      'magnumBreak',
      'provoke',
      'endure',
      'pierce',
      'spearStab',
      'bowlingBash',
      'brandishSpear',
      'spearBoomerang',
      'counterAttack',
      'swiftness',
      'might',
      'haste',
      'magnet',
      'swordMastery',
      'hpRecovery',
      'spearMastery',
      'pecoPecoRide',
      'twoHandQuicken',
    ]);
  });
  it('AC-1: ids are unique, none is heal, every maxLevel is 5', () => {
    const ids = UPGRADES.map((u) => u.id as string);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain(HEAL_ID);
    for (const u of UPGRADES) expect(u.maxLevel).toBe(5);
  });
  it('AC-1: skill entries refer to SKILLS, passive entries to PASSIVES', () => {
    for (const u of UPGRADES) {
      if (u.kind === 'skill') {
        expect(Object.keys(SKILLS)).toContain(u.id);
      } else {
        expect(u.kind).toBe('passive');
        expect(Object.keys(PASSIVES)).toContain(u.id);
      }
    }
    expect(UPGRADES.filter((u) => u.kind === 'skill')).toHaveLength(12);
    expect(UPGRADES.filter((u) => u.kind === 'passive')).toHaveLength(9);
  });
  it('AC-1: isUpgradeId and findUpgrade know the catalog and reject others', () => {
    expect(isUpgradeId('sight')).toBe(true);
    expect(isUpgradeId('magnet')).toBe(true);
    expect(isUpgradeId('nope')).toBe(false);
    expect(isUpgradeId('toString')).toBe(false);
    expect(findUpgrade('might')?.kind).toBe('passive');
    expect(findUpgrade('nope')).toBeUndefined();
  });
  it('AC-1: pickUpgrades on the real catalog with { fireBolt: 1 } gives 3 distinct non-Heal choices at current + 1, seeds 1..50', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const choices = pickUpgrades(UPGRADES, { fireBolt: 1 }, createRng(seed), 3);
      expect(choices).toHaveLength(3);
      expect(new Set(choices.map((c) => c.id)).size).toBe(3);
      for (const choice of choices) {
        expect(choice.id).not.toBe(HEAL_ID);
        expect(choice.level).toBe(choice.id === 'fireBolt' ? 2 : 1);
      }
    }
  });
  it('AC-1: everything at max level gives 3 Heals', () => {
    const levels: Record<string, number> = {};
    for (const u of UPGRADES) levels[u.id] = 5;
    expect(pickUpgrades(UPGRADES, levels, createRng(1), 3)).toEqual([
      { id: HEAL_ID, level: 0 },
      { id: HEAL_ID, level: 0 },
      { id: HEAL_ID, level: 0 },
    ]);
  });
  it('AC-1: with 2 entries left the choices are those 2 plus a Heal', () => {
    const levels: Record<string, number> = {};
    for (const u of UPGRADES) levels[u.id] = 5;
    levels.sight = 1;
    levels.might = 2;
    const choices = pickUpgrades(UPGRADES, levels, createRng(4), 3);
    expect(choices.map((c) => c.id).sort()).toEqual([HEAL_ID, 'might', 'sight']);
  });
});

describe('new-skill card text', () => {
  it('Review: new-skill card text matches base stats', () => {
    const bolt = SKILLS.fireBolt;
    expect(bolt.description).toContain(`${bolt.base.damage} damage`);
    const orbitDef = SKILLS.sight;
    expect(orbitDef.description).toContain(`${orbitDef.base.count} blade`);
    expect(orbitDef.description).toContain(`${orbitDef.base.damage} damage`);
    const pulseDef = SKILLS.magnumBreak;
    expect(pulseDef.description).toContain(`${pulseDef.base.range} px`);
    expect(pulseDef.description).toContain(`${pulseDef.base.damage} damage`);
    expect(pulseDef.description).toContain(`${pulseDef.base.cooldownMs / 1000} s`);
  });
});
