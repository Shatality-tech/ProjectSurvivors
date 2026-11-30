import {
  MAX_ORBIT_BLADES,
  MAX_PROJECTILE_COUNT,
  SKILLS,
  type SkillDef,
  type SkillId,
} from '../data/skills';
import { createCooldown, type Cooldown } from './rules/cooldown';
import { scaledCooldown, scaledDamage } from './rules/skillMath';
import { levelStats, type SkillStats } from './rules/skillStats';

/** One skill the player owns: its level, its stats and its fire gate. */
export interface OwnedSkill {
  readonly def: SkillDef;
  level: number;
  /** Stats of the level as the skill data defines them (no passives). */
  levelStats: SkillStats;
  /** `levelStats` with the Might and Haste modifiers applied; what the skill actually uses. */
  stats: SkillStats;
  readonly cooldown: Cooldown;
}

/** What `state()` reports about one owned skill. */
export interface SkillDescription {
  id: SkillId;
  level: number;
  damage: number;
  cooldownMs: number;
  count: number;
  pierce: number;
  range: number;
  speed: number;
}

/**
 * The skills the player owns (levels 1..5) and their current stats after passives. No Phaser:
 * `SkillSystem` reads it each frame and hands each skill's stats to `ProjectileLauncher`,
 * `OrbitBlades` or `NovaEmitter`.
 */
export class SkillLoadout {
  private readonly owned: OwnedSkill[] = [];
  private damageBonus = 0;
  private cooldownReduction = 0;

  /** `onSkillAdded` runs after a skill is taken (e.g. to reset the orbit blades). */
  constructor(private readonly onSkillAdded: (def: SkillDef) => void) {}

  /** Owned skills in the order taken. Read-only view, no allocation (safe per frame). */
  get skills(): readonly OwnedSkill[] {
    return this.owned;
  }

  /**
   * Gives the player skill `id` at level 1 with the current passive modifiers. Error if already
   * owned.
   */
  addSkill(id: SkillId): void {
    if (this.find(id) !== null) throw new Error(`Skill already owned: ${id}`);
    const def = SKILLS[id];
    const statsAtLevel = levelStats(def.base, def.upgrades, 1);
    const skill: OwnedSkill = {
      def,
      level: 1,
      levelStats: statsAtLevel,
      stats: statsAtLevel,
      cooldown: createCooldown(statsAtLevel.cooldownMs),
    };
    checkPoolLimits(def, statsAtLevel);
    this.refreshStats(skill);
    this.owned.push(skill);
    this.onSkillAdded(def);
  }

  /**
   * Sets an owned skill to `level` (stats and cooldown length follow). Error if not owned;
   * RangeError for a level outside the skill's range.
   */
  setLevel(id: SkillId, level: number): void {
    const skill = this.require(id);
    const statsAtLevel = levelStats(skill.def.base, skill.def.upgrades, level);
    checkPoolLimits(skill.def, statsAtLevel);
    skill.levelStats = statsAtLevel;
    skill.level = level;
    this.refreshStats(skill);
  }

  /**
   * Stores the passive modifiers (Might damage bonus, Haste cooldown reduction, as fractions) and
   * applies them to every owned skill, and to skills taken later.
   */
  setModifiers(damageBonus: number, cooldownReduction: number): void {
    this.damageBonus = damageBonus;
    this.cooldownReduction = cooldownReduction;
    for (let i = 0; i < this.owned.length; i++) this.refreshStats(this.owned[i]!);
  }

  /** The owned skill `id`, or null if not owned. */
  find(id: SkillId): OwnedSkill | null {
    for (let i = 0; i < this.owned.length; i++) {
      if (this.owned[i]!.def.id === id) return this.owned[i]!;
    }
    return null;
  }

  /** The owned skill `id`. Error if not owned. */
  require(id: SkillId): OwnedSkill {
    const skill = this.find(id);
    if (skill === null) throw new Error(`Skill not owned: ${id}`);
    return skill;
  }

  /** Level of an owned skill; 0 if not owned. */
  levelOf(id: SkillId): number {
    return this.find(id)?.level ?? 0;
  }

  /** Levels of all owned skills by id. Allocates: level-up time only. */
  ownedLevels(): Record<string, number> {
    const levels: Record<string, number> = {};
    for (let i = 0; i < this.owned.length; i++) {
      levels[this.owned[i]!.def.id] = this.owned[i]!.level;
    }
    return levels;
  }

  /** Current stats of every owned skill. Allocates: `state()` only. */
  describe(): SkillDescription[] {
    return this.owned.map((skill) => ({
      id: skill.def.id,
      level: skill.level,
      damage: skill.stats.damage,
      cooldownMs: skill.stats.cooldownMs,
      count: skill.stats.count,
      pierce: skill.stats.pierce,
      range: skill.stats.range,
      speed: skill.stats.speed,
    }));
  }

  /** Recomputes `stats` from `levelStats` and the modifiers, and resizes the cooldown. */
  private refreshStats(skill: OwnedSkill): void {
    skill.stats = {
      ...skill.levelStats,
      damage: scaledDamage(skill.levelStats.damage, this.damageBonus),
      cooldownMs: scaledCooldown(skill.levelStats.cooldownMs, this.cooldownReduction),
    };
    skill.cooldown.setDuration(skill.stats.cooldownMs);
  }
}

/**
 * Fails at pick time, not mid-frame, if a level needs more orbit blades or more projectiles per
 * shot than the preallocated arrays hold.
 */
function checkPoolLimits(def: SkillDef, stats: SkillStats): void {
  if (def.kind === 'orbit' && stats.count > MAX_ORBIT_BLADES) {
    throw new RangeError(`${def.id} needs ${stats.count} blades, pool has ${MAX_ORBIT_BLADES}`);
  }
  if (def.kind === 'projectile' && stats.count > MAX_PROJECTILE_COUNT) {
    throw new RangeError(
      `${def.id} fires ${stats.count} projectiles, the limit is ${MAX_PROJECTILE_COUNT}`,
    );
  }
}
