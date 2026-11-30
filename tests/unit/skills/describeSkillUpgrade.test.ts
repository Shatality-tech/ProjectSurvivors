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
