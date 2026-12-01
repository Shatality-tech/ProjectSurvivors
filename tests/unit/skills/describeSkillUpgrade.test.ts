import { describe, expect, it } from 'vitest';
import { describeSkillUpgrade } from '../../../src/skills/rules/skillStats';
import { describeLevelStep } from '../../../src/skills/rules/skillEffects';
import { SKILLS } from '../../../src/data/skills';

describe('describeSkillUpgrade', () => {
  it('AC-2: describes each Bolt level step', () => {
    const texts = SKILLS.fireBolt.upgrades.map((upgrade) => describeSkillUpgrade(upgrade));
    expect(texts).toEqual(['+1 bolt', '+5 damage', '-20% cooldown', '+1 bolt, +1 pierce']);
  });
  it('AC-1: every card (every level of every skill) has non-empty text (describeLevelStep, slice 17)', () => {
    // Provoke's and Endure's steps can have no stat part: the whole card is what must not be empty.
    for (const def of Object.values(SKILLS)) {
      for (let level = 1; level <= def.upgrades.length + 1; level++) {
        expect(describeLevelStep(def, level).length, `${def.id} L${level}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('describeSkillUpgrade: negative steps (phase 9 review)', () => {
  it('negative count, damage and pierce read "-N", not "+-N"', () => {
    expect(describeSkillUpgrade({ countAdd: -1, damageAdd: -5, pierceAdd: -2 })).toBe(
      '-1 bolt, -5 damage, -2 pierce',
    );
  });
});

describe('describeSkillUpgrade: area (slice 16)', () => {
  it('AC-5: Bash steps name the splash: "+15 px splash" for the area step', () => {
    const texts = SKILLS.bash.upgrades.map((u) => describeSkillUpgrade(u, SKILLS.bash.labels));
    expect(texts).toEqual(['+6 damage', '-20% cooldown', '+15 px splash', '+8 damage']);
  });

  it('AC-5: the default label for area is "area"', () => {
    expect(describeSkillUpgrade({ areaAdd: 15 })).toBe('+15 px area');
  });

  it('AC-5: part order is count, range, area, damage, pierce, cooldown, speed', () => {
    const labels = { count: 'hit', range: 'reach', area: 'splash', speed: 'speed' };
    expect(
      describeSkillUpgrade(
        {
          speedPercent: 10,
          cooldownPercent: -10,
          pierceAdd: 1,
          damageAdd: 5,
          areaAdd: 15,
          rangeAdd: 10,
          countAdd: 1,
        },
        labels,
      ),
    ).toBe('+1 hit, +10 px reach, +15 px splash, +5 damage, +1 pierce, -10% cooldown, +10% speed');
  });

  it('AC-5: a negative area step reads "-N px", and a zero one adds nothing', () => {
    expect(describeSkillUpgrade({ areaAdd: -10 })).toBe('-10 px area');
    expect(describeSkillUpgrade({ areaAdd: 0, damageAdd: 3 })).toBe('+3 damage');
  });

  it('AC-5: every skill defines an area label', () => {
    for (const def of Object.values(SKILLS)) expect(def.labels.area.length).toBeGreaterThan(0);
  });
});
