import { describe, expect, it } from 'vitest';
import type { WeaponDef } from '../../../src/data/weapons';
import { WeaponLoadout } from '../../../src/weapons/WeaponLoadout';

function newLoadout(added: WeaponDef[] = []): WeaponLoadout {
  return new WeaponLoadout((def) => added.push(def));
}

describe('WeaponLoadout', () => {
  it('starts empty; addWeapon takes a weapon at level 1 with its base stats', () => {
    const loadout = newLoadout();
    expect(loadout.weapons).toHaveLength(0);
    loadout.addWeapon('bolt');
    expect(loadout.levelOf('bolt')).toBe(1);
    expect(loadout.require('bolt').stats).toEqual({
      damage: 10,
      cooldownMs: 800,
      count: 1,
      pierce: 1,
      speed: 400,
      range: 400,
    });
  });

  it('reports each added weapon to the callback, in the order taken', () => {
    const added: WeaponDef[] = [];
    const loadout = newLoadout(added);
    loadout.addWeapon('bolt');
    loadout.addWeapon('orbit');
    expect(added.map((def) => def.id)).toEqual(['bolt', 'orbit']);
    expect(loadout.weapons.map((weapon) => weapon.def.id)).toEqual(['bolt', 'orbit']);
  });

  it('throws when a weapon is added twice', () => {
    const loadout = newLoadout();
    loadout.addWeapon('bolt');
    expect(() => loadout.addWeapon('bolt')).toThrow('Weapon already owned: bolt');
  });

  it('setLevel changes level and stats; throws for an unowned weapon or a bad level', () => {
    const loadout = newLoadout();
    loadout.addWeapon('bolt');
    loadout.setLevel('bolt', 2);
    expect(loadout.levelOf('bolt')).toBe(2);
    expect(loadout.require('bolt').stats.count).toBe(2);
    expect(() => loadout.setLevel('orbit', 2)).toThrow('Weapon not owned: orbit');
    expect(() => loadout.setLevel('bolt', 6)).toThrow(RangeError);
  });

  it('modifiers apply to owned weapons and to weapons taken later, cooldown included', () => {
    const loadout = newLoadout();
    loadout.addWeapon('bolt');
    loadout.setModifiers(0.5, 0.25);
    expect(loadout.require('bolt').stats.damage).toBe(15);
    expect(loadout.require('bolt').stats.cooldownMs).toBe(600);
    const cooldown = loadout.require('bolt').cooldown;
    cooldown.tryFire(0);
    expect(cooldown.isReady(599)).toBe(false);
    expect(cooldown.isReady(600)).toBe(true);
    loadout.addWeapon('pulse');
    expect(loadout.require('pulse').stats.damage).toBe(18);
    expect(loadout.require('pulse').stats.cooldownMs).toBe(1500);
    // Level stats stay unmodified, so removing the modifiers restores them.
    loadout.setModifiers(0, 0);
    expect(loadout.require('bolt').stats.damage).toBe(10);
  });

  it('levelOf is 0 and find is null for weapons not owned', () => {
    const loadout = newLoadout();
    expect(loadout.levelOf('pulse')).toBe(0);
    expect(loadout.find('pulse')).toBeNull();
  });

  it('ownedLevels and describe list owned weapons only', () => {
    const loadout = newLoadout();
    loadout.addWeapon('bolt');
    loadout.addWeapon('orbit');
    loadout.setLevel('orbit', 3);
    expect(loadout.ownedLevels()).toEqual({ bolt: 1, orbit: 3 });
    expect(loadout.describe().map((weapon) => [weapon.id, weapon.level])).toEqual([
      ['bolt', 1],
      ['orbit', 3],
    ]);
  });
});
