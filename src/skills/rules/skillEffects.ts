import { describeSkillUpgrade, type SkillUpgrade, type UpgradeLabels } from './skillStats';
import { describeStatusOnHit } from './strike';
import type { SkillSelfBuff, SkillStatusOnHit } from './skillTypes';

/** Duration (ms) and strength of the effect a skill puts on enemies (status) or on itself (buff). */
export interface SkillEffectValues {
  readonly durationMs: number;
  readonly strength: number;
}

/** What `describeLevelStep` needs of a skill. `SkillDef` satisfies it. */
export interface LevelStepShape {
  readonly description: string;
  readonly upgrades: readonly SkillUpgrade[];
  readonly labels: UpgradeLabels;
  readonly statusOnHit: Pick<
    SkillStatusOnHit,
    'status' | 'chancePercent' | 'durationMs' | 'fromLevel'
  > | null;
  readonly selfBuff: Pick<
    SkillSelfBuff,
    'invulnerabilityAddMs' | 'invulnerabilityFromLevel'
  > | null;
  /** Present on a proc skill: its effect step reads as a chance ("+8% chance"). */
  readonly proc?: object | null;
}

/**
 * The effect values at `level`: `base` plus the `effectDurationAdd` / `effectStrengthAdd` of
 * upgrades[0..level-2]. RangeError unless level is an integer in 1..upgrades.length + 1.
 * Allocates: pick time only.
 */
export function effectAtLevel(
  base: SkillEffectValues,
  upgrades: readonly SkillUpgrade[],
  level: number,
): SkillEffectValues {
  if (!Number.isInteger(level) || level < 1 || level > upgrades.length + 1) {
    throw new RangeError(`Invalid skill level: ${level}`);
  }
  let durationMs = base.durationMs;
  let strength = base.strength;
  for (let i = 0; i < level - 1; i++) {
    durationMs += upgrades[i]!.effectDurationAdd ?? 0;
    strength += upgrades[i]!.effectStrengthAdd ?? 0;
  }
  return { durationMs, strength };
}

/**
 * Card text for the effect part of one level step: "+5% vulnerable" (strength as a rounded
 * percent, then the status name) and "+1 s duration". Empty when the step changes neither.
 */
export function describeEffectUpgrade(upgrade: SkillUpgrade, statusName: string | null): string {
  const parts: string[] = [];
  if (upgrade.effectStrengthAdd) {
    const percent = Math.round(upgrade.effectStrengthAdd * 100);
    parts.push(statusName === null ? `+${percent}%` : `+${percent}% ${statusName}`);
  }
  if (upgrade.effectDurationAdd) parts.push(`+${upgrade.effectDurationAdd / 1000} s duration`);
  return parts.join(', ');
}

/** Card text for a self buff's invulnerability bonus, at the level it starts only; else empty. */
export function describeSelfBuffLevel(
  buff: Pick<SkillSelfBuff, 'invulnerabilityAddMs' | 'invulnerabilityFromLevel'> | null,
  level: number,
): string {
  if (buff === null || level !== buff.invulnerabilityFromLevel) return '';
  // A buff with no hit window bonus (Frenzy) has nothing to say.
  if (buff.invulnerabilityAddMs <= 0) return '';
  return `+${buff.invulnerabilityAddMs} ms invulnerability`;
}

/**
 * The text of one level-up card for a skill. Level 1: the description plus the status text.
 * Higher levels: the non-empty parts (stat step, effect step, status start, buff bonus) joined
 * with ", ". The one source of skill card text. RangeError for a level without a step.
 * Allocates: card time only.
 */
export function describeLevelStep(def: LevelStepShape, level: number): string {
  if (level === 1) {
    return joinParts([
      def.description,
      describeStatusOnHit(def.statusOnHit, 1),
      describeSelfBuffLevel(def.selfBuff, 1),
    ]);
  }
  const upgrade = def.upgrades[level - 2];
  if (upgrade === undefined) throw new RangeError(`Invalid skill level: ${level}`);
  return joinParts([
    describeSkillUpgrade(upgrade, def.labels),
    describeEffectUpgrade(upgrade, effectName(def)),
    describeStatusOnHit(def.statusOnHit, level),
    describeSelfBuffLevel(def.selfBuff, level),
  ]);
}

/** The noun after the percent in an effect step: the status name, "chance" for a proc, else none. */
function effectName(def: LevelStepShape): string | null {
  if (def.statusOnHit !== null) return def.statusOnHit.status;
  return def.proc != null ? 'chance' : null;
}

/**
 * True if a status with this chance needs a random roll. A certain status (100 %) draws no RNG,
 * so Provoke and the Magnum Break burn never touch the `combat` stream.
 */
export function rollsNeeded(chancePercent: number): boolean {
  return chancePercent < 100;
}

/**
 * Multiplier on a contact hit: `1 - cut` while `nowMs` is before `activeUntilMs`, else 1. A buff
 * that never ran has `activeUntilMs` 0 and never cuts.
 */
export function contactMultiplier(activeUntilMs: number, nowMs: number, cut: number): number {
  return nowMs < activeUntilMs ? 1 - cut : 1;
}

/**
 * How long a timed bonus lasts: `cooldownFraction` of the granting skill's current cooldown. With
 * a fraction below 1 it is always shorter than the cooldown, so it ends before the next cast.
 */
export function timedBonusDurationMs(cooldownMs: number, cooldownFraction: number): number {
  return cooldownMs * cooldownFraction;
}

function joinParts(parts: readonly string[]): string {
  return parts.filter((part) => part !== '').join(', ');
}
