import {
  MAX_ORBIT_BLADES,
  MAX_PROJECTILE_COUNT,
  WEAPONS,
  type WeaponDef,
  type WeaponId,
} from '../data/weapons';
import { createCooldown, type Cooldown } from './rules/cooldown';
import { scaledCooldown, scaledDamage } from './rules/weaponMath';
import { weaponStatsAt, type WeaponStats } from './rules/weaponStats';

/** One weapon the player owns: its level, its stats and its fire gate. */
export interface OwnedWeapon {
  readonly def: WeaponDef;
  level: number;
  /** Stats of the level as the weapon data defines them (no passives). */
  levelStats: WeaponStats;
  /** `levelStats` with the Might and Haste modifiers applied; what the weapon actually uses. */
  stats: WeaponStats;
  readonly cooldown: Cooldown;
}

/** What `state()` reports about one owned weapon. */
export interface WeaponDescription {
  id: WeaponId;
  level: number;
  damage: number;
  cooldownMs: number;
  count: number;
  pierce: number;
  range: number;
  speed: number;
}

/**
 * The weapons the player owns (levels 1..5) and their current stats after passives. No Phaser:
 * `WeaponSystem` reads it each frame and hands each weapon's stats to `BoltLauncher`,
 * `OrbitBlades` or `PulseEmitter`.
 */
export class WeaponLoadout {
  private readonly owned: OwnedWeapon[] = [];
  private damageBonus = 0;
  private cooldownReduction = 0;

  /** `onWeaponAdded` runs after a weapon is taken (e.g. to reset Orbit's blades). */
  constructor(private readonly onWeaponAdded: (def: WeaponDef) => void) {}

  /** Owned weapons in the order taken. Read-only view, no allocation (safe per frame). */
  get weapons(): readonly OwnedWeapon[] {
    return this.owned;
  }

  /**
   * Gives the player weapon `id` at level 1 with the current passive modifiers. Error if already
   * owned.
   */
  addWeapon(id: WeaponId): void {
    if (this.find(id) !== null) throw new Error(`Weapon already owned: ${id}`);
    const def = WEAPONS[id];
    const levelStats = weaponStatsAt(def.base, def.upgrades, 1);
    const weapon: OwnedWeapon = {
      def,
      level: 1,
      levelStats,
      stats: levelStats,
      cooldown: createCooldown(levelStats.cooldownMs),
    };
    checkPoolLimits(def, levelStats);
    this.refreshStats(weapon);
    this.owned.push(weapon);
    this.onWeaponAdded(def);
  }

  /**
   * Sets an owned weapon to `level` (stats and cooldown length follow). Error if not owned;
   * RangeError for a level outside the weapon's range.
   */
  setLevel(id: WeaponId, level: number): void {
    const weapon = this.require(id);
    const levelStats = weaponStatsAt(weapon.def.base, weapon.def.upgrades, level);
    checkPoolLimits(weapon.def, levelStats);
    weapon.levelStats = levelStats;
    weapon.level = level;
    this.refreshStats(weapon);
  }

  /**
   * Stores the passive modifiers (Might damage bonus, Haste cooldown reduction, as fractions) and
   * applies them to every owned weapon, and to weapons taken later.
   */
  setModifiers(damageBonus: number, cooldownReduction: number): void {
    this.damageBonus = damageBonus;
    this.cooldownReduction = cooldownReduction;
    for (let i = 0; i < this.owned.length; i++) this.refreshStats(this.owned[i]!);
  }

  /** The owned weapon `id`, or null if not owned. */
  find(id: WeaponId): OwnedWeapon | null {
    for (let i = 0; i < this.owned.length; i++) {
      if (this.owned[i]!.def.id === id) return this.owned[i]!;
    }
    return null;
  }

  /** The owned weapon `id`. Error if not owned. */
  require(id: WeaponId): OwnedWeapon {
    const weapon = this.find(id);
    if (weapon === null) throw new Error(`Weapon not owned: ${id}`);
    return weapon;
  }

  /** Level of an owned weapon; 0 if not owned. */
  levelOf(id: WeaponId): number {
    return this.find(id)?.level ?? 0;
  }

  /** Levels of all owned weapons by id. Allocates: level-up time only. */
  ownedLevels(): Record<string, number> {
    const levels: Record<string, number> = {};
    for (let i = 0; i < this.owned.length; i++) {
      levels[this.owned[i]!.def.id] = this.owned[i]!.level;
    }
    return levels;
  }

  /** Current stats of every owned weapon. Allocates: `state()` only. */
  describe(): WeaponDescription[] {
    return this.owned.map((weapon) => ({
      id: weapon.def.id,
      level: weapon.level,
      damage: weapon.stats.damage,
      cooldownMs: weapon.stats.cooldownMs,
      count: weapon.stats.count,
      pierce: weapon.stats.pierce,
      range: weapon.stats.range,
      speed: weapon.stats.speed,
    }));
  }

  /** Recomputes `stats` from `levelStats` and the modifiers, and resizes the cooldown. */
  private refreshStats(weapon: OwnedWeapon): void {
    weapon.stats = {
      ...weapon.levelStats,
      damage: scaledDamage(weapon.levelStats.damage, this.damageBonus),
      cooldownMs: scaledCooldown(weapon.levelStats.cooldownMs, this.cooldownReduction),
    };
    weapon.cooldown.setDuration(weapon.stats.cooldownMs);
  }
}

/**
 * Fails at pick time, not mid-frame, if a level needs more Orbit blades or more projectiles per
 * shot than the preallocated arrays hold.
 */
function checkPoolLimits(def: WeaponDef, stats: WeaponStats): void {
  if (def.kind === 'orbit' && stats.count > MAX_ORBIT_BLADES) {
    throw new RangeError(`${def.id} needs ${stats.count} blades, pool has ${MAX_ORBIT_BLADES}`);
  }
  if (def.kind === 'projectile' && stats.count > MAX_PROJECTILE_COUNT) {
    throw new RangeError(
      `${def.id} fires ${stats.count} projectiles, the limit is ${MAX_PROJECTILE_COUNT}`,
    );
  }
}
