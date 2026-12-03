import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../../../src/data/characters';
import { ELEMENT_PALETTE } from '../../../src/data/elements';
import { MAX_COOLDOWN_REDUCTION, SKILLS } from '../../../src/data/skills';
import { effectAtLevel } from '../../../src/skills/rules/skillEffects';
import { skillStats } from '../../../src/skills/rules/skillStats';
import { skillDataProblems } from '../../../src/skills/rules/skillValidation';

// Slice 19e: data of Frenzy, Ignition Break and Death Bound (Numbers table), the data validation
// and the timed-bonus / active-bonus invariant (Implementation plan section 1).

const LIMITS = { maxCooldownReduction: MAX_COOLDOWN_REDUCTION };
const levelOne = (id: 'frenzy' | 'ignitionBreak' | 'deathBound') =>
  skillStats(SKILLS[id], 1, [], LIMITS);

type ValidationShape = Parameters<typeof skillDataProblems>[0][number];

/** A loosely typed copy of a def with extra fields, for validation cases. */
const withFields = (id: keyof typeof SKILLS, fields: Record<string, unknown>): ValidationShape => ({
  ...SKILLS[id],
  ...fields,
});

describe('AC-2: Frenzy data', () => {
  const def = SKILLS.frenzy;

  it('AC-2: a buff with Provoke tags (no damage type, neutral, no family), cooldown 15000 ms, call-out on', () => {
    expect(def.kind).toBe('buff');
    expect(def.tags).toEqual(SKILLS.provoke.tags);
    expect(levelOne('frenzy').cooldownMs).toBe(15000);
    expect(def.callOut).toBe(true);
    expect(def.upgrades).toEqual([]);
  });

  it('AC-2: timer trigger, 6000 ms active, contact damage x0.5, no extra hit window', () => {
    expect(def.selfBuff).toMatchObject({
      trigger: 'timer',
      durationMs: 6000,
      contactDamageCut: 0.5,
      invulnerabilityAddMs: 0,
    });
  });

  it('AC-2: active bonus +0.40 damage and 0.30 cooldown reduction', () => {
    expect(def.selfBuff!.activeBonus).toEqual({ damageBonus: 0.4, cooldownReduction: 0.3 });
  });

  it('AC-2: pulse vulnerable 0.25 for 3000 ms within 150 px every 2000 ms', () => {
    expect(def.selfBuff!.pulse).toEqual({
      status: 'vulnerable',
      strength: 0.25,
      durationMs: 3000,
      rangePx: 150,
      everyMs: 2000,
      taunt: { pullPx: 60, stopAtPx: 40 },
    });
  });

  it('AC-2: Endure stays a contact-hit buff with no active bonus and no pulse', () => {
    expect(SKILLS.endure.selfBuff).toMatchObject({
      trigger: 'contactHit',
      activeBonus: null,
      pulse: null,
    });
  });
});

describe('AC-3: Ignition Break data', () => {
  const def = SKILLS.ignitionBreak;

  it('AC-3: a nova with Magnum Break tags, 36 damage, 1600 ms, radius 160, knockback 50, flame burst look, call-out on', () => {
    expect(def.kind).toBe('nova');
    expect(def.tags).toEqual(SKILLS.magnumBreak.tags);
    expect(def.tags).toEqual({ damageType: 'physical', element: 'fire', families: ['melee'] });
    const stats = levelOne('ignitionBreak');
    expect(stats.damage).toBe(36);
    expect(stats.cooldownMs).toBe(1600);
    expect(stats.range).toBe(160);
    expect(def.knockbackPx).toBe(50);
    expect(def.look).toBe('flameBurst');
    expect(def.callOut).toBe(true);
  });

  it('AC-3: inner burst 60 px takes x2; block burst at most once per 500 ms', () => {
    expect(def.innerBurst).toEqual({ radiusPx: 60, damageMultiplier: 2 });
    expect(def.blockBurst).toEqual({ minGapMs: 500 });
  });

  it('AC-3: burns every enemy hit, 3000 ms, strength 3, from level 1 (certain)', () => {
    expect(def.statusOnHit).toEqual({
      status: 'burn',
      chancePercent: 100,
      durationMs: 3000,
      strength: 3,
      fromLevel: 1,
    });
  });

  it("AC-3: keeps Magnum Break's timed bonus", () => {
    expect(def.timedBonus).toEqual({
      stat: 'damage',
      filter: { damageType: 'physical' },
      bonus: 0.2,
      cooldownFraction: 0.5,
      glowColor: ELEMENT_PALETTE.fire.main,
    });
    expect(def.timedBonus).toEqual(SKILLS.magnumBreak.timedBonus);
  });
});

describe('AC-4: Death Bound data', () => {
  const def = SKILLS.deathBound;

  it('AC-4: a proc with Counter Attack tags, 40 damage, contact-hit trigger', () => {
    expect(def.kind).toBe('proc');
    expect(def.tags).toEqual(SKILLS.counterAttack.tags);
    expect(levelOne('deathBound').damage).toBe(40);
    expect(def.proc!.trigger).toBe('contactHit');
  });

  it('AC-4: the block chance read for Death Bound equals Counter Attack L5 (40 %)', () => {
    const chanceOf = (id: 'counterAttack' | 'deathBound', level: number) =>
      effectAtLevel(
        { durationMs: 0, strength: SKILLS[id].proc!.chance },
        SKILLS[id].upgrades,
        level,
      ).strength;
    expect(chanceOf('deathBound', 1)).toBeCloseTo(0.4, 9);
    expect(chanceOf('deathBound', 1)).toBeCloseTo(chanceOf('counterAttack', 5), 9);
  });

  it('AC-4: reflect window every 10000 ms, open 3000 ms, contact cut 0.5, reflect x5 within 100 px', () => {
    expect(def.reflectWindow).toEqual({
      periodMs: 10000,
      openMs: 3000,
      contactDamageCut: 0.5,
      reflectMultiplier: 5,
      radiusPx: 100,
    });
  });
});

describe('AC-5: contact cuts multiply', () => {
  it('AC-5: Frenzy x Death Bound = 0.5 x 0.5 = 0.25 (Endure is gone once Frenzy exists)', () => {
    const frenzyCut = SKILLS.frenzy.selfBuff!.contactDamageCut;
    const boundCut = SKILLS.deathBound.reflectWindow!.contactDamageCut;
    expect((1 - frenzyCut) * (1 - boundCut)).toBe(0.25);
  });
});

describe('AC-1: new fields are null on every other skill; validation', () => {
  it('AC-1: innerBurst and blockBurst only on Ignition Break; reflectWindow only on Death Bound', () => {
    for (const other of Object.values(SKILLS)) {
      expect(other.innerBurst === null, `${other.id} innerBurst`).toBe(
        other.id !== 'ignitionBreak',
      );
      expect(other.blockBurst === null, `${other.id} blockBurst`).toBe(
        other.id !== 'ignitionBreak',
      );
      expect(other.reflectWindow === null, `${other.id} reflectWindow`).toBe(
        other.id !== 'deathBound',
      );
    }
  });

  it('AC-1: the whole skill table passes skillDataProblems', () => {
    expect(skillDataProblems(Object.values(SKILLS))).toEqual([]);
  });

  it('AC-1: innerBurst or blockBurst on a non-nova skill is a problem', () => {
    const burst = { radiusPx: 10, damageMultiplier: 2 };
    expect(skillDataProblems([withFields('bash', { innerBurst: burst })])).not.toEqual([]);
    expect(skillDataProblems([withFields('bash', { blockBurst: { minGapMs: 500 } })])).not.toEqual(
      [],
    );
  });

  it('AC-1: an inner radius not smaller than the nova range is a problem', () => {
    const wide = { radiusPx: 160, damageMultiplier: 2 };
    expect(skillDataProblems([withFields('ignitionBreak', { innerBurst: wide })])).not.toEqual([]);
  });

  it('AC-1: reflectWindow on a non-proc skill is a problem', () => {
    const reflect = {
      periodMs: 10000,
      openMs: 3000,
      contactDamageCut: 0.5,
      reflectMultiplier: 5,
      radiusPx: 100,
    };
    expect(skillDataProblems([withFields('bash', { reflectWindow: reflect })])).not.toEqual([]);
  });

  it('AC-1: an activeBonus or pulse on a contact-hit buff is a problem', () => {
    const buff = SKILLS.endure.selfBuff!;
    const bonus = { damageBonus: 0.4, cooldownReduction: 0.3 };
    expect(
      skillDataProblems([withFields('endure', { selfBuff: { ...buff, activeBonus: bonus } })]),
    ).not.toEqual([]);
    expect(
      skillDataProblems([
        withFields('endure', { selfBuff: { ...buff, pulse: SKILLS.frenzy.selfBuff!.pulse } }),
      ]),
    ).not.toEqual([]);
  });
});

describe('AC-2 / AC-3: timed-bonus and active-bonus invariant (at most one owned at once)', () => {
  const recipes = Object.values(CHARACTERS).flatMap((character) => character.evolutions);

  it('AC-3: every timedBonus skill lies on one evolution chain: Magnum Break and its evolution Ignition Break', () => {
    const ids = Object.values(SKILLS)
      .filter((def) => def.timedBonus !== null)
      .map((def) => def.id);
    expect(ids.sort()).toEqual(['ignitionBreak', 'magnumBreak']);
    expect(recipes.some((r) => r.base === 'magnumBreak' && r.evolvesInto === 'ignitionBreak')).toBe(
      true,
    );
  });

  it('AC-2: exactly one skill (Frenzy) has an activeBonus', () => {
    const ids = Object.values(SKILLS)
      .filter((def) => def.selfBuff?.activeBonus != null)
      .map((def) => def.id);
    expect(ids).toEqual(['frenzy']);
  });
});
