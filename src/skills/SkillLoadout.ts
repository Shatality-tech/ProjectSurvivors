import {
  MAX_COOLDOWN_REDUCTION,
  MAX_ORBIT_BLADES,
  MAX_PIERCE,
  MAX_SKILLS_OF_KIND,
  MAX_PROJECTILE_COUNT,
  SKILLS,
  type SkillDef,
  type SkillId,
} from '../data/skills';
import { hasRoomForKind } from './rules/kindLimits';
import { createCooldown, type Cooldown } from './rules/cooldown';
import {
  skillStats,
  type SkillStats,
  type StatLimits,
  type StatModifier,
} from './rules/skillStats';

/** One skill the player owns: its level, its stats and its fire gate. */
export interface OwnedSkill {
  readonly def: SkillDef;
  level: number;
  /** Stats of the level with every matching stat modifier applied; what the skill actually uses. */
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
  area: number;
}

const STAT_LIMITS: StatLimits = { maxCooldownReduction: MAX_COOLDOWN_REDUCTION };

/**
 * The skills the player owns (levels 1..5) and their current stats after modifiers. No Phaser:
 * `SkillSystem` reads it each frame and hands each skill's stats to `ProjectileLauncher`,
 * `OrbitBlades` or `NovaEmitter`.
 */
export class SkillLoadout {
  private readonly owned: OwnedSkill[] = [];
  private modifiers: readonly StatModifier[] = [];

  /** `onSkillAdded` runs after a skill is taken (e.g. to reset the orbit blades). */
  constructor(private readonly onSkillAdded: (def: SkillDef) => void) {}

  /** Owned skills in the order taken. Read-only view, no allocation (safe per frame). */
  get skills(): readonly OwnedSkill[] {
    return this.owned;
  }

  /**
   * Gives the player skill `id` at level 1 with the current modifiers. Error if already owned;
   * RangeError if the player already owns as many skills of its kind as the kind modules hold.
   */
  addSkill(id: SkillId): void {
    if (this.find(id) !== null) throw new Error(`Skill already owned: ${id}`);
    const def = SKILLS[id];
    if (!this.hasRoomFor(id)) {
      throw new RangeError(`${id}: no room for another ${def.kind} skill (MAX_SKILLS_OF_KIND)`);
    }
    const stats = finalStats(def, 1, this.modifiers);
    const skill: OwnedSkill = { def, level: 1, stats, cooldown: createCooldown(stats.cooldownMs) };
    this.owned.push(skill);
    this.onSkillAdded(def);
  }

  /**
   * Sets an owned skill to `level` (stats and cooldown length follow). Error if not owned;
   * RangeError for a level outside the skill's range.
   */
  setLevel(id: SkillId, level: number): void {
    const skill = this.require(id);
    const stats = finalStats(skill.def, level, this.modifiers);
    this.applyStats(skill, stats);
    skill.level = level;
  }

  /**
   * Replaces the stat modifiers (each applies to the skills its filter matches) and recomputes every
   * owned skill; skills taken later use them too. The modifiers are first checked against every
   * skill at every level, owned or not, so a RangeError leaves the loadout as it was and a later
   * pick can't fail because of them.
   */
  setModifiers(modifiers: readonly StatModifier[]): void {
    for (const def of Object.values(SKILLS)) {
      for (let level = 1; level <= def.upgrades.length + 1; level++) {
        finalStats(def, level, modifiers);
      }
    }
    this.modifiers = modifiers;
    for (let i = 0; i < this.owned.length; i++) {
      const skill = this.owned[i]!;
      this.applyStats(skill, finalStats(skill.def, skill.level, modifiers));
    }
  }

  /**
   * True if skill `id` can be offered: it is owned (a level-up), or its kind still has room
   * (MAX_SKILLS_OF_KIND). Allocates: level-up time only.
   */
  hasRoomFor(id: SkillId): boolean {
    if (this.find(id) !== null) return true;
    const ownedKinds = this.owned.map((skill) => skill.def.kind);
    return hasRoomForKind(ownedKinds, SKILLS[id].kind, MAX_SKILLS_OF_KIND);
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
      area: skill.stats.area,
    }));
  }

  /** Sets a skill's stats and resizes its cooldown to match. */
  private applyStats(skill: OwnedSkill, stats: SkillStats): void {
    skill.stats = stats;
    skill.cooldown.setDuration(stats.cooldownMs);
  }
}

/**
 * Final stats of `def` at `level` under `modifiers`, checked against the pool sizes, so an
 * over-limit level or modifier fails at pick time, not mid-frame.
 */
function finalStats(def: SkillDef, level: number, modifiers: readonly StatModifier[]): SkillStats {
  const stats = skillStats(def, level, modifiers, STAT_LIMITS);
  checkPoolLimits(def, stats);
  return stats;
}

/**
 * Fails at pick time, not mid-frame, if a level needs more orbit blades, more projectiles per shot
 * or more pierce than the preallocated arrays hold (the hit list holds MAX_PIERCE ids), or a
 * projectile pierce below 1 (0 would still hit once and report a wrong stat).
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
  if (def.kind === 'projectile' && (stats.pierce < 1 || stats.pierce > MAX_PIERCE)) {
    throw new RangeError(`${def.id} pierce ${stats.pierce} is outside 1..${MAX_PIERCE}`);
  }
}
