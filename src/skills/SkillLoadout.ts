import {
  MAX_BOOMERANGS,
  MAX_COOLDOWN_REDUCTION,
  MAX_LAUNCH_TARGETS,
  MAX_LINE_THRUSTS,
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
import { effectAtLevel, type SkillEffectValues } from './rules/skillEffects';
import {
  launchDistanceAtLevel,
  skillStats,
  type SkillStats,
  type StatLimits,
  type StatModifier,
} from './rules/skillStats';
import type { SkillTimedBonus } from './rules/skillTypes';

/** One skill the player owns: its level, its stats and its fire gate. */
export interface OwnedSkill {
  readonly def: SkillDef;
  level: number;
  /**
   * Stats of the level with every matching stat modifier applied; what the skill actually uses.
   * Always `plainStats` or `boostedStats` (the loadout swaps it), never a fresh object.
   */
  stats: SkillStats;
  /** Level stats with the passive modifiers, without the timed bonus. */
  plainStats: SkillStats;
  /** `plainStats` plus the damage bonus of the owned skill that grants a timed bonus. */
  boostedStats: SkillStats;
  /**
   * Duration and strength of its on-hit status, self buff or proc at this level; 0 when it has
   * none yet. For a proc skill the strength is the chance per trigger.
   */
  effect: SkillEffectValues;
  /** Launch distance in px at this level (strikes with a launch); 0 for every other skill. */
  launchDistancePx: number;
  /**
   * Stats of the weapon this skill throws for free (its `freeThrow`) with the current modifiers;
   * null for a skill that throws none.
   */
  freeThrowStats: SkillStats | null;
  readonly cooldown: Cooldown;
  /** True for a skill that replaced its base through an evolution (Sonic Wave); false from `addSkill`. */
  readonly evolved: boolean;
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
  /** Duration in ms of the skill's on-hit status or buff at this level; 0 if none. */
  effectDurationMs: number;
  /** Strength of that status or buff (a fraction, or damage per tick); 0 if none. */
  effectStrength: number;
  /** True for a skill that replaced its base through an evolution. */
  evolved: boolean;
}

const NO_EFFECT: SkillEffectValues = { durationMs: 0, strength: 0 };

/**
 * Length of the fire gate of a skill with no cooldown (a proc skill's is 0): the gate needs a
 * positive length, and a proc skill never fires through it.
 */
const MIN_GATE_MS = 1;

const STAT_LIMITS: StatLimits = { maxCooldownReduction: MAX_COOLDOWN_REDUCTION };

/**
 * The skills the player owns (levels 1..5) and their current stats after modifiers. No Phaser:
 * `SkillSystem` reads it each frame and hands each skill's stats to the module of its kind.
 */
export class SkillLoadout {
  private readonly owned: OwnedSkill[] = [];
  private modifiers: readonly StatModifier[] = [];
  /** True while the timed bonus is on: every skill's `stats` is its `boostedStats`. */
  private boosted = false;

  /**
   * `onSkillAdded` runs after a skill is taken (e.g. to reset the orbit blades);
   * `onSkillLevelChanged` (optional) runs after `setLevel`; `onSkillReplaced` (optional) runs
   * after `replaceSkill` swapped a base for its evolution, before `onSkillAdded` reports the new skill.
   */
  constructor(
    private readonly onSkillAdded: (def: SkillDef) => void,
    private readonly onSkillLevelChanged: (skill: OwnedSkill) => void = () => undefined,
    private readonly onSkillReplaced: (base: SkillDef, evolved: SkillDef) => void = () => undefined,
  ) {}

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
    this.owned.push(this.newOwnedSkill(def, false));
    // The new skill may be the one that grants the timed bonus, which changes every boosted set.
    this.recomputeAll();
    this.onSkillAdded(def);
  }

  /**
   * Evolves owned skill `baseId` into `evolvedId`: the evolved skill (level 1, cooldown ready,
   * flagged `evolved`) takes the base's place in the order taken, and the base is gone. Error if
   * the base is not owned, RangeError if the evolved skill's kind has no room once the base is
   * gone; nothing changes then.
   */
  replaceSkill(baseId: SkillId, evolvedId: SkillId): void {
    const index = this.indexOf(baseId);
    if (index < 0) throw new Error(`Skill not owned: ${baseId}`);
    if (!this.canReplace(baseId, evolvedId)) {
      throw new RangeError(`${evolvedId}: no room to replace ${baseId} (MAX_SKILLS_OF_KIND)`);
    }
    const baseDef = this.owned[index]!.def;
    const evolvedDef = SKILLS[evolvedId];
    // Built before the swap so a stats failure leaves the loadout untouched.
    const evolved = this.newOwnedSkill(evolvedDef, true);
    this.owned[index] = evolved;
    this.recomputeAll();
    this.onSkillReplaced(baseDef, evolvedDef);
    this.onSkillAdded(evolvedDef);
  }

  /**
   * True if `baseId` is owned and the evolved skill's kind has room once the base is gone.
   * Allocates: level-up time only.
   */
  canReplace(baseId: SkillId, evolvedId: SkillId): boolean {
    if (this.indexOf(baseId) < 0) return false;
    const ownedKinds = this.owned
      .filter((skill) => skill.def.id !== baseId)
      .map((skill) => skill.def.kind);
    return hasRoomForKind(ownedKinds, SKILLS[evolvedId].kind, MAX_SKILLS_OF_KIND);
  }

  /**
   * Sets an owned skill to `level` (stats, effect and cooldown length follow), then calls the
   * level-change callback. Error if not owned; RangeError for a level outside the skill's range.
   */
  setLevel(id: SkillId, level: number): void {
    const skill = this.require(id);
    const plain = finalStats(skill.def, level, this.modifiers);
    const effect = effectOf(skill.def, level);
    skill.level = level;
    skill.effect = effect;
    skill.launchDistancePx = launchDistanceOf(skill.def, level);
    this.applyStats(skill, plain, this.boostedFor(skill.def, level));
    this.onSkillLevelChanged(skill);
  }

  /**
   * Switches every owned skill between its plain and boosted stats (the timed bonus on or off).
   * Swaps references only: no allocation, and no cooldown change (the bonus is damage only).
   */
  setBoosted(on: boolean): void {
    this.boosted = on;
    for (let i = 0; i < this.owned.length; i++) {
      const skill = this.owned[i]!;
      skill.stats = on ? skill.boostedStats : skill.plainStats;
    }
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
    this.recomputeAll();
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
      effectDurationMs: skill.effect.durationMs,
      effectStrength: skill.effect.strength,
      evolved: skill.evolved,
    }));
  }

  /** Index in the order taken of owned skill `id`; -1 if not owned. */
  private indexOf(id: SkillId): number {
    for (let i = 0; i < this.owned.length; i++) {
      if (this.owned[i]!.def.id === id) return i;
    }
    return -1;
  }

  /** A level 1 skill with the current modifiers and a ready cooldown. */
  private newOwnedSkill(def: SkillDef, evolved: boolean): OwnedSkill {
    const stats = finalStats(def, 1, this.modifiers);
    return {
      freeThrowStats: freeThrowStatsOf(def, this.modifiers),
      def,
      level: 1,
      stats,
      plainStats: stats,
      boostedStats: stats,
      effect: effectOf(def, 1),
      launchDistancePx: launchDistanceOf(def, 1),
      cooldown: createCooldown(gateLengthMs(stats)),
      evolved,
    };
  }

  /** Recomputes the plain and boosted stats of every owned skill, keeping the on/off state. */
  private recomputeAll(): void {
    for (let i = 0; i < this.owned.length; i++) {
      const skill = this.owned[i]!;
      const plain = finalStats(skill.def, skill.level, this.modifiers);
      skill.freeThrowStats = freeThrowStatsOf(skill.def, this.modifiers);
      this.applyStats(skill, plain, this.boostedFor(skill.def, skill.level));
    }
  }

  /**
   * Stats of `def` at `level` with the modifiers plus the timed bonus of the owned skill that
   * grants one. The bonus only matches the skills its filter names, so the others come out equal
   * to their plain stats; the granting skill itself is never boosted. Allocates: pick and modifier time only.
   */
  private boostedFor(def: SkillDef, level: number): SkillStats {
    const bonus = this.timedBonusSource();
    // The skill that grants the bonus never gets it itself, even when its cooldown drops below
    // the time the bonus still has left.
    if (bonus === null || def.timedBonus !== null) return finalStats(def, level, this.modifiers);
    const bonusModifier: StatModifier = {
      stat: bonus.stat,
      filter: bonus.filter,
      add: 0,
      bonus: bonus.bonus,
    };
    return finalStats(def, level, [...this.modifiers, bonusModifier]);
  }

  /** The timed bonus of the owned skill that grants one (at most one skill does), else null. */
  private timedBonusSource(): SkillTimedBonus | null {
    for (let i = 0; i < this.owned.length; i++) {
      const bonus = this.owned[i]!.def.timedBonus;
      if (bonus !== null) return bonus;
    }
    return null;
  }

  /** Sets a skill's plain and boosted stats, points `stats` at the one in use, resizes its cooldown. */
  private applyStats(skill: OwnedSkill, plain: SkillStats, boosted: SkillStats): void {
    skill.plainStats = plain;
    skill.boostedStats = boosted;
    skill.stats = this.boosted ? boosted : plain;
    skill.cooldown.setDuration(gateLengthMs(skill.stats));
  }
}

/** The launch distance of `def` at `level`, or 0 for a skill that launches nothing. */
function launchDistanceOf(def: SkillDef, level: number): number {
  return def.launch === null ? 0 : launchDistanceAtLevel(def.launch, def.upgrades, level);
}

/** The stats of the weapon `def` throws for free, at its fixed level; null when it throws none. */
function freeThrowStatsOf(def: SkillDef, modifiers: readonly StatModifier[]): SkillStats | null {
  if (def.freeThrow === null) return null;
  return finalStats(SKILLS[def.freeThrow.skill], def.freeThrow.level, modifiers);
}

/** The fire gate length for a skill's stats: its cooldown, or `MIN_GATE_MS` when it has none. */
function gateLengthMs(stats: SkillStats): number {
  return Math.max(stats.cooldownMs, MIN_GATE_MS);
}

/**
 * The effect of `def` at `level`: its on-hit status from the status's first level on, else its
 * self buff, else its proc chance (as the strength), else none.
 */
function effectOf(def: SkillDef, level: number): SkillEffectValues {
  const status = def.statusOnHit;
  if (status !== null) {
    if (level < status.fromLevel) return NO_EFFECT;
    const base = { durationMs: status.durationMs, strength: status.strength };
    return effectAtLevel(base, def.upgrades, level);
  }
  const proc = def.proc;
  if (proc !== null) {
    return effectAtLevel({ durationMs: 0, strength: proc.chance }, def.upgrades, level);
  }
  const buff = def.selfBuff;
  if (buff === null) return NO_EFFECT;
  const base = { durationMs: buff.durationMs, strength: buff.contactDamageCut };
  return effectAtLevel(base, def.upgrades, level);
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
 * or more line thrusts than the look images hold, or more launch targets or spears than the
 * preallocated buffers hold, or more pierce than the preallocated arrays hold (the hit list holds MAX_PIERCE ids), or a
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
  if (def.kind === 'line' && stats.count > MAX_LINE_THRUSTS) {
    throw new RangeError(
      `${def.id} makes ${stats.count} thrusts, the limit is ${MAX_LINE_THRUSTS}`,
    );
  }
  if (def.launch !== null && stats.count > MAX_LAUNCH_TARGETS) {
    throw new RangeError(
      `${def.id} launches ${stats.count} targets, the limit is ${MAX_LAUNCH_TARGETS}`,
    );
  }
  if (def.kind === 'bounce' && stats.count > MAX_BOOMERANGS) {
    throw new RangeError(`${def.id} throws ${stats.count} spears, the pool has ${MAX_BOOMERANGS}`);
  }
  if (def.kind === 'projectile' && (stats.pierce < 1 || stats.pierce > MAX_PIERCE)) {
    throw new RangeError(`${def.id} pierce ${stats.pierce} is outside 1..${MAX_PIERCE}`);
  }
}
