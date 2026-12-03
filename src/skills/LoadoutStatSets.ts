import {
  MAX_BOOMERANGS,
  MAX_COOLDOWN_REDUCTION,
  MAX_LAUNCH_TARGETS,
  MAX_LINE_TARGETS,
  MAX_LINE_THRUSTS,
  MAX_ORBIT_BLADES,
  MAX_PIERCE,
  MAX_PROJECTILE_COUNT,
  SKILLS,
  type SkillDef,
} from '../data/skills';
import {
  skillStats,
  type SkillStats,
  type StatLimits,
  type StatModifier,
} from './rules/skillStats';
import type { SkillActiveBonus, SkillTimedBonus } from './rules/skillTypes';

/**
 * Length of the fire gate of a skill with no cooldown (a proc skill's is 0): the gate needs a
 * positive length, and a proc skill never fires through it.
 */
const MIN_GATE_MS = 1;

const STAT_LIMITS: StatLimits = { maxCooldownReduction: MAX_COOLDOWN_REDUCTION };

/**
 * The four stat sets of one skill at one level: with the passive modifiers only (`plain`), plus the
 * timed bonus (`boosted`), plus the active bonus (`buffed`), or plus both (`buffedBoosted`).
 */
export interface StatSets {
  readonly plain: SkillStats;
  readonly boosted: SkillStats;
  readonly buffed: SkillStats;
  readonly buffedBoosted: SkillStats;
}

/** The bonuses granted by the owned skills right now; null when no owned skill grants one. */
export interface GrantedBonuses {
  readonly timed: SkillTimedBonus | null;
  readonly active: SkillActiveBonus | null;
}

/**
 * Builds the four stat sets of `def` at `level` under `modifiers` and the bonuses the owned skills
 * grant. A skill that grants a bonus never gets that bonus itself (its own cooldown would shrink,
 * or its damage would feed on itself). Sets that no bonus changes are the plain object. Allocates:
 * pick and modifier time only. RangeError if a level or modifier is out of range (`finalStats`).
 */
export function buildStatSets(
  def: SkillDef,
  level: number,
  modifiers: readonly StatModifier[],
  bonuses: GrantedBonuses,
): StatSets {
  const plain = finalStats(def, level, modifiers);
  const timedModifiers =
    bonuses.timed === null || def.timedBonus !== null ? [] : [timedBonusModifier(bonuses.timed)];
  const activeModifiers =
    bonuses.active === null || def.selfBuff?.activeBonus != null
      ? []
      : activeBonusModifiers(bonuses.active);
  const base: StatSetBase = { def, level, modifiers, plain };
  return {
    plain,
    boosted: withModifiers(base, timedModifiers),
    buffed: withModifiers(base, activeModifiers),
    buffedBoosted: withModifiers(base, [...timedModifiers, ...activeModifiers]),
  };
}

/** The plain and the buffed stats of the weapon a skill throws for free. */
export interface FreeThrowSets {
  readonly plain: SkillStats;
  readonly buffed: SkillStats;
}

/**
 * The stats of the weapon `def` throws for free, at its fixed level, plain and with the active
 * bonus (the thrown weapon feeds on Frenzy like any skill; it never gets the timed bonus); null
 * when `def` throws none. Allocates: pick and modifier time only.
 */
export function freeThrowSetsOf(
  def: SkillDef,
  modifiers: readonly StatModifier[],
  active: SkillActiveBonus | null,
): FreeThrowSets | null {
  if (def.freeThrow === null) return null;
  const thrown = SKILLS[def.freeThrow.skill];
  const sets = buildStatSets(thrown, def.freeThrow.level, modifiers, { timed: null, active });
  return { plain: sets.plain, buffed: sets.buffed };
}

/**
 * Final stats of `def` at `level` under `modifiers`, checked against the pool sizes, so an
 * over-limit level or modifier fails at pick time, not mid-frame.
 */
export function finalStats(
  def: SkillDef,
  level: number,
  modifiers: readonly StatModifier[],
): SkillStats {
  const stats = skillStats(def, level, modifiers, STAT_LIMITS);
  checkPoolLimits(def, stats);
  return stats;
}

/** The fire gate length for a skill's plain stats: its cooldown, or `MIN_GATE_MS` when it has none. */
export function gateLengthMs(plain: SkillStats): number {
  return Math.max(plain.cooldownMs, MIN_GATE_MS);
}

/**
 * The factor the gate's next cooldown is multiplied by: the buffed cooldown over the plain one
 * while the active bonus is on, else 1. A skill with no cooldown (a proc's) always gets 1.
 */
export function nextFireScale(
  plain: SkillStats,
  buffed: SkillStats,
  isActiveBonusOn: boolean,
): number {
  if (!isActiveBonusOn || plain.cooldownMs <= 0) return 1;
  return Math.min(1, buffed.cooldownMs / plain.cooldownMs);
}

/** What every stat set of one skill at one level starts from. */
interface StatSetBase {
  readonly def: SkillDef;
  readonly level: number;
  readonly modifiers: readonly StatModifier[];
  readonly plain: SkillStats;
}

/** The stats with `extra` modifiers added after the base's, or `plain` itself when there are none. */
function withModifiers(base: StatSetBase, extra: readonly StatModifier[]): SkillStats {
  if (extra.length === 0) return base.plain;
  return finalStats(base.def, base.level, [...base.modifiers, ...extra]);
}

/** A timed bonus as a modifier on the skills its filter names. */
function timedBonusModifier(bonus: SkillTimedBonus): StatModifier {
  return { stat: bonus.stat, filter: bonus.filter, add: 0, bonus: bonus.bonus };
}

/** An active bonus as two modifiers on every skill: more damage, a shorter cooldown. */
function activeBonusModifiers(bonus: SkillActiveBonus): StatModifier[] {
  return [
    { stat: 'damage', filter: {}, add: 0, bonus: bonus.damageBonus },
    { stat: 'cooldownMs', filter: {}, add: 0, bonus: -bonus.cooldownReduction },
  ];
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
  if (def.kind === 'line' && (def.lineTargets ?? 1) > MAX_LINE_TARGETS) {
    throw new RangeError(
      `${def.id} has ${def.lineTargets} lines, the limit is ${MAX_LINE_TARGETS}`,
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
