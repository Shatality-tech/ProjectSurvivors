import { describe, expect, it } from 'vitest';
import { ELITE_TUNING, PICKUPS, PICKUP_TUNING } from '../../../src/data/pickups';
import { ENEMIES } from '../../../src/data/enemies';
import { STAGES } from '../../../src/data/stages';

// Slice 15c (docs/slices/15c-elite-chest-pickups.md): data checks.

describe('AC-4: PICKUPS table', () => {
  it('AC-4: five kinds with the weights 50 / 8 / 15 / 15 / 12', () => {
    expect(Object.keys(PICKUPS).sort()).toEqual(
      ['awakeningPotion', 'battleManual', 'gemVacuum', 'redPotion', 'yggdrasilBerry'].sort(),
    );
    expect(PICKUPS.redPotion.weight).toBe(50);
    expect(PICKUPS.yggdrasilBerry.weight).toBe(8);
    expect(PICKUPS.awakeningPotion.weight).toBe(15);
    expect(PICKUPS.battleManual.weight).toBe(15);
    expect(PICKUPS.gemVacuum.weight).toBe(12);
    const total = Object.values(PICKUPS).reduce((sum, entry) => sum + entry.weight, 0);
    expect(total).toBe(100);
  });

  it('AC-4: tuning numbers (1 % drop, pools of 24 and 4)', () => {
    expect(PICKUP_TUNING.killDropChance).toBe(0.01);
    expect(PICKUP_TUNING.pickupPoolSize).toBe(24);
    expect(PICKUP_TUNING.chestPoolSize).toBe(4);
  });
});

describe('AC-3: pickup tuning', () => {
  it('AC-3: Red Potion heals 30, Awakening x0.75 for 10000 ms, Manual +50 % for 30000 ms', () => {
    expect(PICKUP_TUNING.redPotionHeal).toBe(30);
    expect(PICKUP_TUNING.awakeningMs).toBe(10000);
    expect(PICKUP_TUNING.awakeningCooldownScale).toBe(0.75);
    expect(PICKUP_TUNING.battleManualMs).toBe(30000);
    expect(PICKUP_TUNING.battleManualXpBonus).toBe(0.5);
  });

  it('AC-3: pickup radius 8 px beyond the player, chest radius 14 px, chest pickup 40 px below', () => {
    expect(PICKUP_TUNING.pickupRadius).toBe(8);
    expect(PICKUP_TUNING.chestRadius).toBe(14);
    expect(PICKUP_TUNING.chestPickupOffsetY).toBe(40);
  });
});

describe('AC-6: names and textures', () => {
  it('AC-6: the call-out names', () => {
    expect(PICKUPS.redPotion.name).toBe('Red Potion');
    expect(PICKUPS.yggdrasilBerry.name).toBe('Yggdrasil Berry');
    expect(PICKUPS.awakeningPotion.name).toBe('Awakening Potion');
    expect(PICKUPS.battleManual.name).toBe('Battle Manual');
    expect(PICKUPS.gemVacuum.name).toBe('Gem vacuum');
  });

  it('AC-6: every kind has its own non-empty texture key', () => {
    const keys = Object.values(PICKUPS).map((entry) => entry.texture);
    for (const key of keys) expect(key.length).toBeGreaterThan(0);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('AC-1: elite tuning', () => {
  it('AC-1: spawns at stage 120000 ms, HP x8, scale x1.5, gold tint', () => {
    expect(ELITE_TUNING.atStageMs).toBe(120000);
    expect(ELITE_TUNING.hpFactor).toBe(8);
    expect(ELITE_TUNING.scale).toBe(1.5);
    expect(ELITE_TUNING.tint).toBe(0xffc83c);
  });

  it('AC-1: the elite comes before the boss in every stage and is the roster brute', () => {
    for (const stage of STAGES) {
      expect(ELITE_TUNING.atStageMs).toBeLessThan(stage.bossAtMs);
      expect(ENEMIES[stage.roster.brute]).toBeDefined();
    }
    expect(STAGES[0]!.roster.brute).toBe('thiefBugMale');
    expect(ENEMIES.thiefBugMale.hp * ELITE_TUNING.hpFactor).toBe(400);
  });
});
