import { describe, expect, it } from 'vitest';
import { describeSkillUpgrade } from '../../../src/skills/rules/skillStats';
import { SKILLS } from '../../../src/data/skills';

describe('describeSkillUpgrade', () => {
  it('AC-2: describes each Bolt level step', () => {
    const texts = SKILLS.fireBolt.upgrades.map((upgrade) => describeSkillUpgrade(upgrade));
    expect(texts).toEqual(['+1 bolt', '+5 damage', '-20% cooldown', '+1 bolt, +1 pierce']);
  });
  it('AC-2: every real upgrade step has non-empty text', () => {
    for (const def of Object.values(SKILLS)) {
      for (const upgrade of def.upgrades) {
        expect(describeSkillUpgrade(upgrade).length).toBeGreaterThan(0);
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
