import { describe, expect, it } from 'vitest';
import {
  contactMultiplier,
  describeEffectUpgrade,
  describeSelfBuffLevel,
  effectAtLevel,
  rollsNeeded,
  timedBonusDurationMs,
} from '../../../src/skills/rules/skillEffects';
import { SKILLS } from '../../../src/data/skills';

// Slice 17 (docs/slices/17-swordman-kit.md, Implementation plan section 1): pure rules for the
// effects a skill puts on enemies (status) or on itself (buff).

describe('effectAtLevel', () => {
  const upgrades = [
    { effectStrengthAdd: 0.05 },
    { effectDurationAdd: 1000 },
    {},
    { effectDurationAdd: 500, effectStrengthAdd: 0.1 },
  ];
  const base = { durationMs: 3000, strength: 0.15 };

  it('AC-3: level 1 is the base values', () => {
    expect(effectAtLevel(base, upgrades, 1)).toEqual({ durationMs: 3000, strength: 0.15 });
  });

  it('AC-3: level n adds the effect fields of upgrades[0..n-2] in order', () => {
    const l2 = effectAtLevel(base, upgrades, 2);
    expect(l2.durationMs).toBe(3000);
    expect(l2.strength).toBeCloseTo(0.2, 9);
    const l3 = effectAtLevel(base, upgrades, 3);
    expect(l3.durationMs).toBe(4000);
    expect(l3.strength).toBeCloseTo(0.2, 9);
    const l5 = effectAtLevel(base, upgrades, 5);
    expect(l5.durationMs).toBe(4500);
    expect(l5.strength).toBeCloseTo(0.3, 9);
  });

  it('AC-3: an upgrade without effect fields changes nothing', () => {
    expect(effectAtLevel(base, [{ damageAdd: 5 }, { rangeAdd: 10 }], 3)).toEqual(base);
  });

  it('AC-3: returns a new object and leaves the base untouched', () => {
    const result = effectAtLevel(base, upgrades, 5);
    expect(result).not.toBe(base);
    expect(base).toEqual({ durationMs: 3000, strength: 0.15 });
  });

  it('AC-3: a level outside 1..upgrades.length + 1 throws RangeError', () => {
    for (const bad of [0, -1, 6, 100]) {
      expect(() => effectAtLevel(base, upgrades, bad)).toThrow(RangeError);
    }
    expect(() => effectAtLevel(base, [], 2)).toThrow(RangeError);
    expect(effectAtLevel(base, [], 1)).toEqual(base);
  });

  it('AC-1: Provoke vulnerable per level is 0.15 / 0.15 / 0.20 / 0.20 / 0.25 for 3000 / 3000 / 3000 / 4000 / 4000 ms', () => {
    const strengths = [0.15, 0.15, 0.2, 0.2, 0.25];
    const durations = [3000, 3000, 3000, 4000, 4000];
    const status = SKILLS.provoke.statusOnHit!;
    for (let level = 1; level <= 5; level++) {
      const effect = effectAtLevel(
        { durationMs: status.durationMs, strength: status.strength },
        SKILLS.provoke.upgrades,
        level,
      );
      expect(effect.strength, `L${level} strength`).toBeCloseTo(strengths[level - 1]!, 9);
      expect(effect.durationMs, `L${level} duration`).toBe(durations[level - 1]);
    }
  });

  it('AC-1: Endure duration per level is 2000 / 3000 / 3000 / 4000 / 4000 ms', () => {
    const durations = [2000, 3000, 3000, 4000, 4000];
    const buff = SKILLS.endure.selfBuff!;
    for (let level = 1; level <= 5; level++) {
      const effect = effectAtLevel(
        { durationMs: buff.durationMs, strength: buff.contactDamageCut },
        SKILLS.endure.upgrades,
        level,
      );
      expect(effect.durationMs, `L${level}`).toBe(durations[level - 1]);
      expect(effect.strength, `L${level} cut`).toBeCloseTo(0.5, 9);
    }
  });
});

describe('describeEffectUpgrade', () => {
  it('AC-1: a strength step reads "+5% vulnerable" (strength x 100, rounded, then the status name)', () => {
    expect(describeEffectUpgrade({ effectStrengthAdd: 0.05 }, 'vulnerable')).toBe('+5% vulnerable');
    expect(describeEffectUpgrade({ effectStrengthAdd: 0.1 }, 'vulnerable')).toBe('+10% vulnerable');
  });

  it('AC-1: floating point noise is rounded away (0.07 x 100 is 7.000000000000001)', () => {
    expect(describeEffectUpgrade({ effectStrengthAdd: 0.07 }, 'vulnerable')).toBe('+7% vulnerable');
  });

  it('AC-1: a duration step reads "+1 s duration"', () => {
    expect(describeEffectUpgrade({ effectDurationAdd: 1000 }, 'vulnerable')).toBe('+1 s duration');
    expect(describeEffectUpgrade({ effectDurationAdd: 2000 }, null)).toBe('+2 s duration');
  });

  it('AC-1: a step with neither field is an empty string', () => {
    expect(describeEffectUpgrade({}, 'vulnerable')).toBe('');
    expect(describeEffectUpgrade({ damageAdd: 5, rangeAdd: 30 }, null)).toBe('');
  });

  it('AC-1: a step with both fields names both parts', () => {
    const text = describeEffectUpgrade(
      { effectStrengthAdd: 0.05, effectDurationAdd: 1000 },
      'vulnerable',
    );
    expect(text).toContain('+5% vulnerable');
    expect(text).toContain('+1 s duration');
  });

  it('AC-1: the real Provoke steps read as the card texts say', () => {
    const texts = SKILLS.provoke.upgrades.map((upgrade) =>
      describeEffectUpgrade(upgrade, 'vulnerable'),
    );
    expect(texts).toEqual(['', '+5% vulnerable', '+1 s duration', '+5% vulnerable']);
  });
});

describe('describeSelfBuffLevel', () => {
  const buff = { invulnerabilityAddMs: 200, invulnerabilityFromLevel: 5 };

  it('AC-1: the level that starts the invulnerability bonus reads "+200 ms invulnerability"', () => {
    expect(describeSelfBuffLevel(buff, 5)).toBe('+200 ms invulnerability');
  });

  it('AC-1: every other level is an empty string', () => {
    for (const level of [1, 2, 3, 4, 6]) expect(describeSelfBuffLevel(buff, level)).toBe('');
  });

  it('AC-1: no buff is an empty string', () => {
    expect(describeSelfBuffLevel(null, 5)).toBe('');
  });

  it('AC-1: a different from-level moves the text with it', () => {
    const early = { invulnerabilityAddMs: 100, invulnerabilityFromLevel: 2 };
    expect(describeSelfBuffLevel(early, 2)).toBe('+100 ms invulnerability');
    expect(describeSelfBuffLevel(early, 5)).toBe('');
  });
});

describe('rollsNeeded', () => {
  it('AC-6: a certain status (100%) needs no roll, so it draws no RNG', () => {
    expect(rollsNeeded(100)).toBe(false);
  });

  it('AC-6: anything below 100% needs a roll', () => {
    for (const chance of [25, 50, 99, 99.9, 1, 0.5]) expect(rollsNeeded(chance)).toBe(true);
  });

  it('AC-6: Provoke and the Magnum Break burn are certain; Fatal Blow is not', () => {
    expect(rollsNeeded(SKILLS.provoke.statusOnHit!.chancePercent)).toBe(false);
    expect(rollsNeeded(SKILLS.magnumBreak.statusOnHit!.chancePercent)).toBe(false);
    expect(rollsNeeded(SKILLS.bash.statusOnHit!.chancePercent)).toBe(true);
  });
});

describe('contactMultiplier', () => {
  it('AC-4: while now is before the active end the hit is cut (1 - cut)', () => {
    expect(contactMultiplier(2000, 0, 0.5)).toBeCloseTo(0.5, 9);
    expect(contactMultiplier(2000, 1999, 0.5)).toBeCloseTo(0.5, 9);
  });

  it('AC-4: at the active end and after it the multiplier is 1', () => {
    expect(contactMultiplier(2000, 2000, 0.5)).toBe(1);
    expect(contactMultiplier(2000, 5000, 0.5)).toBe(1);
  });

  it('AC-4: a buff that never ran (activeUntil 0) never cuts', () => {
    expect(contactMultiplier(0, 0, 0.5)).toBe(1);
    expect(contactMultiplier(0, 100, 0.5)).toBe(1);
  });

  it('AC-4: a cut of 1 blocks the hit entirely; a cut of 0 changes nothing', () => {
    expect(contactMultiplier(1000, 10, 1)).toBeCloseTo(0, 9);
    expect(contactMultiplier(1000, 10, 0)).toBe(1);
  });

  it('AC-4: Endure at L1 turns a contact hit of 8 into 4', () => {
    const cut = SKILLS.endure.selfBuff!.contactDamageCut;
    expect(8 * contactMultiplier(1000, 0, cut)).toBeCloseTo(4, 9);
  });
});

describe('timedBonusDurationMs', () => {
  it('AC-2: half of the cooldown: 1000 ms at 2000, 800 ms at 1600', () => {
    expect(timedBonusDurationMs(2000, 0.5)).toBeCloseTo(1000, 9);
    expect(timedBonusDurationMs(1600, 0.5)).toBeCloseTo(800, 9);
  });

  it('AC-2: Magnum Break L4 with Haste L5 (cooldown 960 ms) gives 480 ms', () => {
    const cooldownMs = 2000 * 0.8 * (1 - 0.4);
    expect(cooldownMs).toBeCloseTo(960, 9);
    expect(timedBonusDurationMs(cooldownMs, 0.5)).toBeCloseTo(480, 9);
  });

  it('AC-2: always shorter than the cooldown, so the bonus ends before the next cast', () => {
    for (const cooldownMs of [100, 480, 960, 1600, 2000, 6000]) {
      expect(timedBonusDurationMs(cooldownMs, 0.5)).toBeLessThan(cooldownMs);
      expect(timedBonusDurationMs(cooldownMs, 0.99)).toBeLessThan(cooldownMs);
    }
  });

  it('AC-2: the real fire bonus uses the data fraction (0.5)', () => {
    const fraction = SKILLS.magnumBreak.timedBonus!.cooldownFraction;
    expect(fraction).toBe(0.5);
    expect(timedBonusDurationMs(2000, fraction)).toBeCloseTo(1000, 9);
  });
});
