import { describe, expect, it } from 'vitest';
import { SHEET } from '../../../src/data/art';
import {
  CHARACTERS,
  CHARACTER_PICKS,
  DEFAULT_CHARACTER,
  DEFAULT_PICK_INDEX,
  isCharacterId,
} from '../../../src/data/characters';
import { PASSIVES } from '../../../src/data/passives';
import { isSkillId } from '../../../src/data/skills';

const characters = Object.values(CHARACTERS);

describe('character data', () => {
  it('each entry is stored under its own id, and the default exists', () => {
    for (const [id, character] of Object.entries(CHARACTERS)) expect(character.id).toBe(id);
    expect(CHARACTERS[DEFAULT_CHARACTER]).toBeDefined();
  });

  it('every character starts with a real skill and has a name', () => {
    for (const character of characters) {
      expect(isSkillId(character.startingSkill)).toBe(true);
      expect(character.name.length).toBeGreaterThan(0);
    }
  });

  it('stats are positive and the body fits inside the drawn sprite with a whole-pixel offset', () => {
    for (const { stats, art } of characters) {
      for (const value of Object.values(stats)) expect(value).toBeGreaterThan(0);
      expect(stats.radius * 2).toBeLessThanOrEqual(art.size);
      expect(Number.isInteger(art.size / 2 - stats.radius)).toBe(true);
      expect(art.frame).toBeGreaterThanOrEqual(0);
      expect(art.frame).toBeLessThan(SHEET.frameCount);
    }
  });

  it('the wizard has the design-number player stats (design-numbers section 1)', () => {
    expect(CHARACTERS.wizard.stats).toEqual({
      speed: 160,
      maxHp: 100,
      radius: 14,
      invulnerabilityMs: 500,
      gemPickupRadius: 100,
      contactDamageTaken: 1,
    });
    expect(CHARACTERS.wizard.startingSkill).toBe('fireBolt');
  });
});

describe('slice 16: Knight and the class list', () => {
  it('AC-1: the knight has max HP 140, speed 150, radius 14, invulnerability 500, pickup 100 and starts with bash', () => {
    expect(CHARACTERS.knight.stats).toEqual({
      speed: 150,
      maxHp: 140,
      radius: 14,
      invulnerabilityMs: 500,
      gemPickupRadius: 100,
      contactDamageTaken: 0.75,
    });
    expect(CHARACTERS.knight.startingSkill).toBe('bash');
    expect(CHARACTERS.knight.name).toBe('Knight');
  });

  it('AC-1: the wizard is unchanged and stays the default character', () => {
    expect(CHARACTERS.wizard.stats).toEqual({
      speed: 160,
      maxHp: 100,
      radius: 14,
      invulnerabilityMs: 500,
      gemPickupRadius: 100,
      contactDamageTaken: 1,
    });
    expect(CHARACTERS.wizard.startingSkill).toBe('fireBolt');
    expect(DEFAULT_CHARACTER).toBe('wizard');
  });

  it('AC-1: every character starts with a skill from its own pool, and every pool entry is a skill id', () => {
    for (const character of characters) {
      expect(character.skillPool).toContain(character.startingSkill);
      for (const id of character.skillPool) expect(isSkillId(id)).toBe(true);
    }
  });

  it('AC-1: the pools are the wizard (Fire Bolt, Sight) and the knight (Bash, Magnum Break, Provoke, Endure)', () => {
    expect(CHARACTERS.wizard.skillPool).toEqual(['fireBolt', 'sight']);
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
  });

  it('AC-1: class passives: the wizard has none, the knight has Sword Mastery and Increase HP Recovery', () => {
    expect(CHARACTERS.wizard.classPassives).toEqual([]);
    expect(CHARACTERS.knight.classPassives).toEqual([
      'swordMastery',
      'hpRecovery',
      'spearMastery',
      'pecoPecoRide',
      'twoHandQuicken',
    ]);
  });

  it('AC-1: every class passive is flagged classOnly in the passive data, and the shared ones are not', () => {
    const classPassives = new Set<string>(
      Object.values(CHARACTERS).flatMap((character) => [...character.classPassives]),
    );
    for (const passive of Object.values(PASSIVES)) {
      expect(passive.classOnly, passive.id).toBe(classPassives.has(passive.id));
    }
  });

  it('AC-1: Magnum Break is only in the knight pool (classes do not share skills)', () => {
    expect(CHARACTERS.wizard.skillPool).not.toContain('magnumBreak');
    expect(CHARACTERS.knight.skillPool).toContain('magnumBreak');
  });

  it('AC-1: CHARACTER_PICKS is Knight, Wizard, Archer (locked), Thief (locked), in that order', () => {
    expect(CHARACTER_PICKS).toEqual([
      { name: 'Knight', character: 'knight' },
      { name: 'Wizard', character: 'wizard' },
      { name: 'Archer', character: null },
      { name: 'Thief', character: null },
    ]);
  });

  it('AC-1: every unlocked pick names a character that exists', () => {
    for (const entry of CHARACTER_PICKS) {
      if (entry.character !== null) expect(CHARACTERS[entry.character]).toBeDefined();
    }
  });

  it('AC-2: the default highlighted card is the first one, the Knight', () => {
    expect(DEFAULT_PICK_INDEX).toBe(0);
    expect(CHARACTER_PICKS[DEFAULT_PICK_INDEX]?.character).toBe('knight');
  });

  it('AC-3: isCharacterId accepts own keys only', () => {
    expect(isCharacterId('knight')).toBe(true);
    expect(isCharacterId('wizard')).toBe(true);
    expect(isCharacterId('archer')).toBe(false);
    expect(isCharacterId('swordman')).toBe(false); // slice 19 AC-1: renamed to knight, no alias
    expect(isCharacterId('toString')).toBe(false);
    expect(isCharacterId('')).toBe(false);
  });
});
