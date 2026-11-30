import { describe, expect, it } from 'vitest';
import { describeWeaponUpgrade } from '../../../src/weapons/rules/weaponStats';
import { WEAPONS } from '../../../src/data/weapons';

describe('describeWeaponUpgrade', () => {
  it('AC-2: describes each Bolt level step', () => {
    const texts = WEAPONS.bolt.upgrades.map((upgrade) => describeWeaponUpgrade(upgrade));
    expect(texts).toEqual(['+1 bolt', '+5 damage', '-20% cooldown', '+1 bolt, +1 pierce']);
  });
  it('AC-2: every real upgrade step has non-empty text', () => {
    for (const def of Object.values(WEAPONS)) {
      for (const upgrade of def.upgrades) {
        expect(describeWeaponUpgrade(upgrade).length).toBeGreaterThan(0);
      }
    }
  });
});
