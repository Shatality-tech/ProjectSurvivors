import { scaledCooldown, scaledDamage } from './skillMath';
import type {
  DamageType,
  Element,
  SkillFamily,
  SkillKind,
  SkillLaunch,
  SkillTags,
} from './skillTypes';

/**
 * Resolved stats of a skill at one level. damage per hit, cooldownMs in ms, count = projectiles per
 * shot, pierce = enemies one projectile hits before it is released, speed in px/s, range in px of travel.
 */
export interface SkillStats {
  readonly damage: number;
  readonly cooldownMs: number;
  readonly count: number;
  readonly pierce: number;
  readonly speed: number;
  readonly range: number;
  /** px; strike splash radius, 0 for skills that don't use it. */
  readonly area: number;
}

/** What one level adds on top of the previous one. cooldownPercent -20 means a 20% shorter cooldown. */
export interface SkillUpgrade {
  readonly damageAdd?: number;
  readonly countAdd?: number;
  readonly pierceAdd?: number;
  readonly cooldownPercent?: number;
  /** px added to range (projectile travel, orbit radius, nova radius). */
  readonly rangeAdd?: number;
  /** Speed change in percent: +25 = 25% faster (orbit turn speed). */
  readonly speedPercent?: number;
  /** px added to area (strike splash radius). */
  readonly areaAdd?: number;
  /** Ms added to the duration of the skill's on-hit status or self buff. */
  readonly effectDurationAdd?: number;
  /** Added to the strength of the skill's on-hit status or the cut of its self buff. */
  readonly effectStrengthAdd?: number;
  /** px added to a launch strike's launch distance (Bowling Bash). */
  readonly launchAdd?: number;
}

/** Nouns used in card text for one skill (the thing `countAdd`, `rangeAdd` and `speedPercent` change). */
export interface UpgradeLabels {
  readonly count: string;
  readonly range: string;
  readonly speed: string;
  readonly area: string;
}

const DEFAULT_LABELS: UpgradeLabels = {
  count: 'bolt',
  range: 'range',
  speed: 'speed',
  area: 'area',
};

/**
 * Stats at `level`: 1 = base; level n applies upgrades[0..n-2] in order. Returns a new object
 * (call at level-up, not per frame). RangeError unless level is an integer in [1, upgrades.length + 1].
 */
export function levelStats(
  base: SkillStats,
  upgrades: readonly SkillUpgrade[],
  level: number,
): SkillStats {
  if (!Number.isInteger(level) || level < 1 || level > upgrades.length + 1) {
    throw new RangeError(`Invalid skill level: ${level}`);
  }
  let damage = base.damage;
  let cooldownMs = base.cooldownMs;
  let count = base.count;
  let pierce = base.pierce;
  let speed = base.speed;
  let range = base.range;
  let area = base.area;
  for (let i = 0; i < level - 1; i++) {
    const upgrade = upgrades[i]!;
    damage += upgrade.damageAdd ?? 0;
    count += upgrade.countAdd ?? 0;
    pierce += upgrade.pierceAdd ?? 0;
    cooldownMs = (cooldownMs * (100 + (upgrade.cooldownPercent ?? 0))) / 100;
    range += upgrade.rangeAdd ?? 0;
    speed = (speed * (100 + (upgrade.speedPercent ?? 0))) / 100;
    area += upgrade.areaAdd ?? 0;
  }
  return { damage, cooldownMs, count, pierce, speed, range, area };
}

/**
 * Launch distance in px of a launch strike at `level`: `launch.distancePx` plus the `launchAdd` of
 * upgrades[0..level-2]. RangeError unless level is an integer in 1..upgrades.length + 1.
 */
export function launchDistanceAtLevel(
  launch: Pick<SkillLaunch, 'distancePx' | 'pathPushPx'>,
  upgrades: readonly SkillUpgrade[],
  level: number,
): number {
  if (!Number.isInteger(level) || level < 1 || level > upgrades.length + 1) {
    throw new RangeError(`Invalid skill level: ${level}`);
  }
  let distance = launch.distancePx;
  for (let i = 0; i < level - 1; i++) distance += upgrades[i]!.launchAdd ?? 0;
  return distance;
}

/** A stat that modifiers can change. */
export type ModifiableStat = keyof SkillStats;

/**
 * Which skills a modifier applies to. Every field that is set must match; `{}` matches every skill.
 * `kind` exists because a stat means different things per kind (speed is px/s for projectiles but
 * turn speed for orbit), so e.g. "+projectile speed" must name the kind.
 */
export interface SkillFilter {
  readonly kind?: SkillKind;
  readonly damageType?: DamageType;
  readonly element?: Element;
  readonly family?: SkillFamily;
}

/**
 * One change to one stat of the skills its filter matches. `add` is flat (in the stat's unit),
 * `bonus` a fraction: 0.1 = +10 %, -0.4 = 40 % less. Sources: passives today; stat passives,
 * masteries and cards later.
 */
export interface StatModifier {
  readonly stat: ModifiableStat;
  readonly filter: SkillFilter;
  readonly add: number;
  readonly bonus: number;
}

/** Caps applied by the pipeline (numbers from data/skills.ts). */
export interface StatLimits {
  /** Highest total cooldown reduction, a fraction in [0, 1) (0.75 = never below 25 %). */
  readonly maxCooldownReduction: number;
}

/** What the pipeline needs to know about a skill. `SkillDef` satisfies it. */
export interface ModifiableSkill {
  readonly kind: SkillKind;
  readonly tags: SkillTags;
  readonly base: SkillStats;
  readonly upgrades: readonly SkillUpgrade[];
}

/** True if every field set in `filter` matches the skill (families: the skill has that family). */
export function matchesFilter(
  skill: Pick<ModifiableSkill, 'kind' | 'tags'>,
  filter: SkillFilter,
): boolean {
  if (filter.kind !== undefined && filter.kind !== skill.kind) return false;
  if (filter.damageType !== undefined && filter.damageType !== skill.tags.damageType) return false;
  if (filter.element !== undefined && filter.element !== skill.tags.element) return false;
  if (filter.family !== undefined && !skill.tags.families.includes(filter.family)) return false;
  return true;
}

/**
 * Final stats of `skill` at `level` with `modifiers` applied. Order: level stats (base, then the
 * upgrades), then per stat the matching modifiers' flat adds, then their bonuses. Bonuses add up
 * (two +10 % make +20 %, not +21 %):
 * - damage = scaledDamage(level damage + adds, bonuses): RangeError on a negative total bonus;
 * - cooldownMs = scaledCooldown(level cooldown + adds, min(-bonuses, maxCooldownReduction)), but
 *   never below level cooldown * (1 - maxCooldownReduction), so flat adds can't pass the cap either
 *   and the result is > 0 for any skill with a cooldown (a cooldown of 0, a proc skill's, stays 0). RangeError on a net positive bonus (a slowdown) or a negative
 *   cooldown before bonuses;
 * - speed, range = (level value + adds) * (1 + bonuses); count and pierce the same, rounded down
 *   (whole blades, projectiles and hits). RangeError if negative or not finite, or a count below 1.
 * With today's passives the results equal the old `scaledDamage` / `scaledCooldown` path bit for
 * bit (adding 0 and negating twice are exact). Allocates: pick time only, never per frame.
 */
export function skillStats(
  skill: ModifiableSkill,
  level: number,
  modifiers: readonly StatModifier[],
  limits: StatLimits,
): SkillStats {
  const { maxCooldownReduction } = limits;
  if (
    !Number.isFinite(maxCooldownReduction) ||
    maxCooldownReduction < 0 ||
    maxCooldownReduction >= 1
  ) {
    throw new RangeError(`Invalid max cooldown reduction: ${maxCooldownReduction}`);
  }
  const atLevel = levelStats(skill.base, skill.upgrades, level);
  const matching = modifiers.filter((modifier) => matchesFilter(skill, modifier.filter));
  const damage = sumFor(matching, 'damage');
  const cooldown = sumFor(matching, 'cooldownMs');
  return {
    damage: scaledDamage(atLevel.damage + damage.add, damage.bonus),
    cooldownMs: cappedCooldown(atLevel.cooldownMs, cooldown, maxCooldownReduction),
    count: wholeCount(atLevel.count, sumFor(matching, 'count')),
    pierce: Math.floor(scaledStat('pierce', atLevel.pierce, sumFor(matching, 'pierce'))),
    speed: scaledStat('speed', atLevel.speed, sumFor(matching, 'speed')),
    range: scaledStat('range', atLevel.range, sumFor(matching, 'range')),
    area: scaledStat('area', atLevel.area, sumFor(matching, 'area')),
  };
}

/** Flat adds and bonuses of the modifiers for one stat, summed in list order (starting at 0). */
function sumFor(
  modifiers: readonly StatModifier[],
  stat: ModifiableStat,
): { add: number; bonus: number } {
  let add = 0;
  let bonus = 0;
  for (const modifier of modifiers) {
    if (modifier.stat !== stat) continue;
    add += modifier.add;
    bonus += modifier.bonus;
  }
  return { add, bonus };
}

/**
 * Cooldown after modifiers, floored at the capped value. Math.max returns one of its arguments
 * unchanged, so below the cap the result is exactly scaledCooldown's.
 */
function cappedCooldown(
  levelCooldownMs: number,
  sum: { add: number; bonus: number },
  maxCooldownReduction: number,
): number {
  const reduction = Math.min(-sum.bonus, maxCooldownReduction);
  const floorMs = levelCooldownMs * (1 - maxCooldownReduction);
  return Math.max(scaledCooldown(levelCooldownMs + sum.add, reduction), floorMs);
}

/** Count after modifiers, rounded down; RangeError below 1 (a skill always has one of itself). */
function wholeCount(levelCount: number, sum: { add: number; bonus: number }): number {
  const count = Math.floor(scaledStat('count', levelCount, sum));
  if (count < 1) throw new RangeError(`Invalid count: ${count}`);
  return count;
}

function scaledStat(
  stat: ModifiableStat,
  value: number,
  sum: { add: number; bonus: number },
): number {
  const result = (value + sum.add) * (1 + sum.bonus);
  if (!Number.isFinite(result) || result < 0) throw new RangeError(`Invalid ${stat}: ${result}`);
  return result;
}

/** "+5" for positive values, "-5" for negative ones. */
function signed(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}

/**
 * Card text for one level step, parts in the order count, range, area, launch, damage, pierce, cooldown, speed,
 * e.g. "+1 bolt", "+5 damage", "-20% cooldown", "+20 px radius, +25% turn speed".
 */
export function describeSkillUpgrade(
  upgrade: SkillUpgrade,
  labels: UpgradeLabels = DEFAULT_LABELS,
): string {
  const parts: string[] = [];
  if (upgrade.countAdd) parts.push(`${signed(upgrade.countAdd)} ${labels.count}`);
  if (upgrade.rangeAdd) parts.push(`${signed(upgrade.rangeAdd)} px ${labels.range}`);
  if (upgrade.areaAdd) parts.push(`${signed(upgrade.areaAdd)} px ${labels.area}`);
  if (upgrade.launchAdd) parts.push(`${signed(upgrade.launchAdd)} px launch`);
  if (upgrade.damageAdd) parts.push(`${signed(upgrade.damageAdd)} damage`);
  if (upgrade.pierceAdd) parts.push(`${signed(upgrade.pierceAdd)} pierce`);
  if (upgrade.cooldownPercent) parts.push(`${upgrade.cooldownPercent}% cooldown`);
  if (upgrade.speedPercent) parts.push(`${signed(upgrade.speedPercent)}% ${labels.speed}`);
  return parts.join(', ');
}
