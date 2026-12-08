import { MAX_SKILLS_OF_KIND, SKILLS, type SkillDef, type SkillId } from '../data/skills';
import { hasRoomForKind } from './rules/kindLimits';
import { createCooldown, type Cooldown } from './rules/cooldown';
import { effectAtLevel, type SkillEffectValues } from './rules/skillEffects';
import { launchDistanceAtLevel, type SkillStats, type StatModifier } from './rules/skillStats';
import type { SkillActiveBonus, SkillTimedBonus } from './rules/skillTypes';
import {
  buildStatSets,
  finalStats,
  freeThrowSetsOf,
  type FreeThrowSets,
  gateLengthMs,
  nextFireScale,
  type StatSets,
} from './LoadoutStatSets';

/** One skill the player owns: its level, its stats and its fire gate. */
export interface OwnedSkill {
  readonly def: SkillDef;
  level: number;
  /**
   * Stats of the level with every matching stat modifier applied; what the skill actually uses.
   * Always one of the four sets below (the loadout swaps it), never a fresh object.
   */
  stats: SkillStats;
  /** Level stats with the passive modifiers, without the timed or active bonus. */
  plainStats: SkillStats;
  /** `plainStats` plus the damage bonus of the owned skill that grants a timed bonus. */
  boostedStats: SkillStats;
  /** `plainStats` plus the bonuses of the owned timer buff that grants an active bonus (Frenzy). */
  buffedStats: SkillStats;
  /** `plainStats` plus the timed bonus and the active bonus. */
  buffedBoostedStats: SkillStats;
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
  /** The free weapon's stats without the active bonus; `freeThrowStats` points at this or the next. */
  freeThrowPlainStats: SkillStats | null;
  /** The free weapon's stats with the active bonus (Frenzy). */
  freeThrowBuffedStats: SkillStats | null;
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
 * The skills the player owns (levels 1..5) and their current stats after modifiers. No Phaser:
 * `SkillSystem` reads it each frame and hands each skill's stats to the module of its kind.
 */
export class SkillLoadout {
  private readonly owned: OwnedSkill[] = [];
  private modifiers: readonly StatModifier[] = [];
  /** True while the timed bonus is on (Magnum Break's). */
  private boosted = false;
  /** True while the active bonus is on (Frenzy's). */
  private buffed = false;
  /** Factor on every cooldown skill's next gate from the Awakening Potion; 1 when it is off. */
  private pickupScale = 1;

  /**
   * `onSkillAdded` runs after a skill is taken (e.g. to reset the orbit blades);
   * `onSkillLevelChanged` (optional) runs after `setLevel`; `onSkillsRemoved` (optional) runs
   * after an evolution took its base's place (and, for a union, removed the partner), with the
   * removed skills (base first) and the evolved one, before `onSkillAdded` reports the evolved skill.
   */
  constructor(
    private readonly onSkillAdded: (def: SkillDef) => void,
    private readonly onSkillLevelChanged: (skill: OwnedSkill) => void = () => undefined,
    private readonly onSkillsRemoved: (
      removed: readonly SkillDef[],
      evolved: SkillDef,
    ) => void = () => undefined,
  ) {}

  /** True while the active bonus is on (Frenzy's). */
  get activeBonusOn(): boolean {
    return this.buffed;
  }

  /** The Awakening Potion's cooldown factor now in force (1 when off). */
  get pickupCooldownScale(): number {
    return this.pickupScale;
  }

  /** Owned skills in the order taken. Read-only view, no allocation (safe per frame). */
  get skills(): readonly OwnedSkill[] {
    return this.owned;
  }

  /** Number of owned skills. */
  get ownedCount(): number {
    return this.owned.length;
  }

  /**
   * Name, level and evolved flag of every owned skill, in the order taken (an evolution sits in
   * its base's place). Allocates: run start and pick time only.
   */
  ownedEntries(): { name: string; level: number; evolved: boolean }[] {
    return this.owned.map((skill) => ({
      name: skill.def.name,
      level: skill.level,
      evolved: skill.evolved,
    }));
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
    if (this.indexOf(baseId) < 0) throw new Error(`Skill not owned: ${baseId}`);
    if (!this.canReplace(baseId, evolvedId)) {
      throw new RangeError(`${evolvedId}: no room to replace ${baseId} (MAX_SKILLS_OF_KIND)`);
    }
    this.evolve(baseId, null, evolvedId);
  }

  /**
   * A union: the evolved skill takes `baseId`'s place in the order taken and `partnerId` leaves the
   * loadout, so the list is one shorter. Error if either is not owned, RangeError if the evolved
   * skill's kind has no room once both are gone; nothing changes then.
   */
  mergeSkills(baseId: SkillId, partnerId: SkillId, evolvedId: SkillId): void {
    if (this.indexOf(baseId) < 0) throw new Error(`Skill not owned: ${baseId}`);
    if (this.indexOf(partnerId) < 0) throw new Error(`Skill not owned: ${partnerId}`);
    if (!this.canMerge(baseId, partnerId, evolvedId)) {
      throw new RangeError(
        `${evolvedId}: no room to merge ${baseId} and ${partnerId} (MAX_SKILLS_OF_KIND)`,
      );
    }
    this.evolve(baseId, partnerId, evolvedId);
  }

  /**
   * True if `baseId` is owned and the evolved skill's kind has room once the base is gone.
   * Allocates: level-up time only.
   */
  canReplace(baseId: SkillId, evolvedId: SkillId): boolean {
    if (this.indexOf(baseId) < 0) return false;
    return this.hasRoomWithout([baseId], evolvedId);
  }

  /**
   * True if both skills are owned and the evolved skill's kind has room once both are gone.
   * Allocates: level-up time only.
   */
  canMerge(baseId: SkillId, partnerId: SkillId, evolvedId: SkillId): boolean {
    if (this.indexOf(baseId) < 0 || this.indexOf(partnerId) < 0) return false;
    return this.hasRoomWithout([baseId, partnerId], evolvedId);
  }

  /**
   * Sets an owned skill to `level` (stats, effect and cooldown length follow), then calls the
   * level-change callback. Error if not owned; RangeError for a level outside the skill's range.
   */
  setLevel(id: SkillId, level: number): void {
    const skill = this.require(id);
    const sets = this.statSetsFor(skill.def, level);
    const effect = effectOf(skill.def, level);
    skill.level = level;
    skill.effect = effect;
    skill.launchDistancePx = launchDistanceOf(skill.def, level);
    this.applyStats(skill, sets);
    this.onSkillLevelChanged(skill);
  }

  /**
   * Switches every owned skill to or from its boosted stats (the timed bonus on or off). Swaps
   * references only: no allocation, and no cooldown change (the bonus is damage only).
   */
  setBoosted(on: boolean): void {
    this.boosted = on;
    for (let i = 0; i < this.owned.length; i++) this.pointStats(this.owned[i]!);
  }

  /**
   * Switches every owned skill to or from its buffed stats (the active bonus on or off: Frenzy's
   * +40 % damage and -30 % cooldown). Swaps references and each gate's next-fire scale only: no
   * allocation, and a cooldown that is already running keeps its length.
   */
  setActiveBonus(on: boolean): void {
    this.buffed = on;
    for (let i = 0; i < this.owned.length; i++) {
      const skill = this.owned[i]!;
      this.pointStats(skill);
      this.applyGateScale(skill);
    }
  }

  /**
   * Sets the Awakening Potion's factor on the **next** cooldown of every skill that has one (a
   * proc skill's minimum gate is left alone), with the same next-fire semantics as Frenzy: a fire
   * inside the window gets a shorter gate, a gate already running keeps its length. New skills
   * use it too. Multiplies with Frenzy's. No allocation. RangeError unless finite and in (0, 1].
   */
  setPickupCooldownScale(scale: number): void {
    if (!Number.isFinite(scale) || scale <= 0 || scale > 1) {
      throw new RangeError(`Invalid pickup cooldown scale: ${scale}`);
    }
    this.pickupScale = scale;
    for (let i = 0; i < this.owned.length; i++) this.applyGateScale(this.owned[i]!);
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

  /**
   * Shared path of `replaceSkill` and `mergeSkills`: the evolved skill takes `baseId`'s index and
   * `partnerId` (if any) is spliced out. The new skill is built first, so a stats failure leaves the
   * loadout untouched.
   */
  private evolve(baseId: SkillId, partnerId: SkillId | null, evolvedId: SkillId): void {
    const baseIndex = this.indexOf(baseId);
    const removed: SkillDef[] = [this.owned[baseIndex]!.def];
    const evolvedDef = SKILLS[evolvedId];
    const evolved = this.newOwnedSkill(evolvedDef, true);
    this.owned[baseIndex] = evolved;
    if (partnerId !== null) {
      const partnerIndex = this.indexOf(partnerId);
      removed.push(this.owned[partnerIndex]!.def);
      this.owned.splice(partnerIndex, 1);
    }
    this.recomputeAll();
    this.onSkillsRemoved(removed, evolvedDef);
    this.onSkillAdded(evolvedDef);
  }

  /** True if skill `evolvedId`'s kind has room once the skills `gone` are no longer owned. */
  private hasRoomWithout(gone: readonly SkillId[], evolvedId: SkillId): boolean {
    const ownedKinds = this.owned
      .filter((skill) => !gone.includes(skill.def.id))
      .map((skill) => skill.def.kind);
    return hasRoomForKind(ownedKinds, SKILLS[evolvedId].kind, MAX_SKILLS_OF_KIND);
  }

  /** A level 1 skill with the current modifiers and a ready cooldown. */
  private newOwnedSkill(def: SkillDef, evolved: boolean): OwnedSkill {
    const sets = this.statSetsFor(def, 1);
    const skill: OwnedSkill = {
      freeThrowStats: null,
      freeThrowPlainStats: null,
      freeThrowBuffedStats: null,
      def,
      level: 1,
      stats: sets.plain,
      plainStats: sets.plain,
      boostedStats: sets.boosted,
      buffedStats: sets.buffed,
      buffedBoostedStats: sets.buffedBoosted,
      effect: effectOf(def, 1),
      launchDistancePx: launchDistanceOf(def, 1),
      cooldown: createCooldown(gateLengthMs(sets.plain)),
      evolved,
    };
    this.applyFreeThrowSets(skill, freeThrowSetsOf(def, this.modifiers, this.activeBonusSource()));
    this.applyStats(skill, sets);
    return skill;
  }

  /** Recomputes the stat sets of every owned skill, keeping the bonuses' on/off state. */
  private recomputeAll(): void {
    for (let i = 0; i < this.owned.length; i++) {
      const skill = this.owned[i]!;
      this.applyFreeThrowSets(
        skill,
        freeThrowSetsOf(skill.def, this.modifiers, this.activeBonusSource()),
      );
      this.applyStats(skill, this.statSetsFor(skill.def, skill.level));
    }
  }

  /** The four stat sets of `def` at `level` with the modifiers and the bonuses the owned skills grant. */
  private statSetsFor(def: SkillDef, level: number): StatSets {
    return buildStatSets(def, level, this.modifiers, {
      timed: this.timedBonusSource(),
      active: this.activeBonusSource(),
    });
  }

  /** The timed bonus of the owned skill that grants one (at most one is owned), else null. */
  private timedBonusSource(): SkillTimedBonus | null {
    for (let i = 0; i < this.owned.length; i++) {
      const bonus = this.owned[i]!.def.timedBonus;
      if (bonus !== null) return bonus;
    }
    return null;
  }

  /** The active bonus of the owned timer buff that grants one (at most one is owned), else null. */
  private activeBonusSource(): SkillActiveBonus | null {
    for (let i = 0; i < this.owned.length; i++) {
      const bonus = this.owned[i]!.def.selfBuff?.activeBonus ?? null;
      if (bonus !== null) return bonus;
    }
    return null;
  }

  /**
   * Stores a skill's stat sets, points `stats` at the one in use and sizes its gate: the gate's
   * length is always the plain cooldown (the active bonus cuts it through the next-fire scale, so
   * it can never be cut twice).
   */
  private applyStats(skill: OwnedSkill, sets: StatSets): void {
    skill.plainStats = sets.plain;
    skill.boostedStats = sets.boosted;
    skill.buffedStats = sets.buffed;
    skill.buffedBoostedStats = sets.buffedBoosted;
    this.pointStats(skill);
    skill.cooldown.setDuration(gateLengthMs(sets.plain));
    this.applyGateScale(skill);
  }

  /** Stores the free weapon's two stat sets (null for a skill that throws none) and points at one. */
  private applyFreeThrowSets(skill: OwnedSkill, sets: FreeThrowSets | null): void {
    skill.freeThrowPlainStats = sets?.plain ?? null;
    skill.freeThrowBuffedStats = sets?.buffed ?? null;
    this.pointStats(skill);
  }

  /** Points `skill.stats` and `skill.freeThrowStats` at the sets the bonus flags select. */
  private pointStats(skill: OwnedSkill): void {
    skill.freeThrowStats = this.buffed ? skill.freeThrowBuffedStats : skill.freeThrowPlainStats;
    if (this.buffed) {
      skill.stats = this.boosted ? skill.buffedBoostedStats : skill.buffedStats;
    } else {
      skill.stats = this.boosted ? skill.boostedStats : skill.plainStats;
    }
  }

  /** Sets the gate's next-fire scale from the plain and buffed cooldowns and the Awakening factor. */
  private applyGateScale(skill: OwnedSkill): void {
    const awakeningScale = skill.plainStats.cooldownMs > 0 ? this.pickupScale : 1;
    skill.cooldown.setNextFireScale(
      nextFireScale(skill.plainStats, skill.buffedStats, this.buffed) * awakeningScale,
    );
  }
}

/** The launch distance of `def` at `level`, or 0 for a skill that launches nothing. */
function launchDistanceOf(def: SkillDef, level: number): number {
  return def.launch === null ? 0 : launchDistanceAtLevel(def.launch, def.upgrades, level);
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
