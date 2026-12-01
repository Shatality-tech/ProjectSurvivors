import type { SkillStats, SkillUpgrade } from './skillStats';
import type {
  SkillEvolution,
  SkillKind,
  SkillSelfBuff,
  SkillStatusOnHit,
  SkillTags,
  SkillTimedBonus,
} from './skillTypes';

/** The parts of a skill definition that `skillDataProblems` checks. `SkillDef` satisfies it. */
export interface SkillShape {
  readonly id: string;
  readonly tags: SkillTags;
  /** Skills that must be owned before this one is offered. */
  readonly requires: readonly string[];
  readonly evolution: SkillEvolution | null;
  /** The checks that need these are skipped when they are absent. */
  readonly kind?: SkillKind;
  readonly base?: Pick<SkillStats, 'area' | 'damage'>;
  readonly upgrades?: readonly Pick<
    SkillUpgrade,
    'damageAdd' | 'effectDurationAdd' | 'effectStrengthAdd'
  >[];
  readonly statusOnHit?:
    (Omit<SkillStatusOnHit, 'strength'> & { readonly strength?: number }) | null;
  readonly selfBuff?: SkillSelfBuff | null;
  readonly knockbackPx?: number;
  readonly timedBonus?: SkillTimedBonus | null;
}

/**
 * Checks the links between skills and the shape of their effects: tags, prerequisites
 * (`requires`), evolutions, damage type against damage, strike area, on-hit status, self buff,
 * knockback and timed bonus. Returns one message per problem, prefixed with the skill id, or an
 * empty list when the data is sound. Pure and allocating; meant for unit tests of the skill
 * table, not for runtime.
 */
export function skillDataProblems(skills: readonly SkillShape[]): string[] {
  const problems: string[] = [];
  const byId = new Map<string, SkillShape>();
  for (const skill of skills) {
    if (byId.has(skill.id)) problems.push(`${skill.id}: duplicate skill id`);
    byId.set(skill.id, skill);
  }
  for (const skill of skills) {
    problems.push(...familyProblems(skill));
    problems.push(...requiresProblems(skill, byId));
    problems.push(...evolutionProblems(skill, byId));
    problems.push(...effectProblems(skill));
  }
  const bonusSources = skills.filter((skill) => skill.timedBonus != null);
  if (bonusSources.length > 1) {
    // The loadout precomputes one boosted stat set, which assumes a single source.
    problems.push(`${bonusSources[1]!.id}: only one skill may have a timedBonus`);
  }
  return problems;
}

/** Damage-type, strike, status, buff, knockback and timed-bonus checks of one skill. */
function effectProblems(skill: SkillShape): string[] {
  return [
    ...damageTypeProblems(skill),
    ...strikeAreaProblems(skill),
    ...statusProblems(skill),
    ...selfBuffProblems(skill),
    ...effectUpgradeProblems(skill),
    ...knockbackProblems(skill),
    ...timedBonusProblems(skill),
  ];
}

/** A skill with no damage type deals no damage, and a skill with one deals some. */
function damageTypeProblems(skill: SkillShape): string[] {
  if (skill.base === undefined) return [];
  const addsDamage = (skill.upgrades ?? []).some((upgrade) => upgrade.damageAdd !== undefined);
  if (skill.tags.damageType === null && (skill.base.damage > 0 || addsDamage)) {
    return [`${skill.id}: a skill with no damage type must deal no damage`];
  }
  if (skill.tags.damageType !== null && skill.base.damage <= 0) {
    return [`${skill.id}: a skill with a damage type needs base damage > 0`];
  }
  return [];
}

function strikeAreaProblems(skill: SkillShape): string[] {
  if (skill.kind === 'strike' && !(skill.base !== undefined && skill.base.area > 0)) {
    return [`${skill.id}: strike skill needs base area > 0`];
  }
  return [];
}

/** An on-hit status needs a sane chance, duration, strength and level. */
function statusProblems(skill: SkillShape): string[] {
  const status = skill.statusOnHit;
  if (status === undefined || status === null) return [];
  const problems: string[] = [];
  if (!(status.chancePercent > 0 && status.chancePercent <= 100)) {
    problems.push(`${skill.id}: statusOnHit chance must be in (0, 100]`);
  }
  if (!(status.durationMs > 0)) problems.push(`${skill.id}: statusOnHit duration must be > 0`);
  if (status.strength !== undefined && !(status.strength >= 0)) {
    problems.push(`${skill.id}: statusOnHit strength must be >= 0`);
  }
  const maxLevel = maxLevelOf(skill);
  if (!(
    Number.isInteger(status.fromLevel) &&
    status.fromLevel >= 1 &&
    status.fromLevel <= maxLevel
  )) {
    problems.push(`${skill.id}: statusOnHit fromLevel must be in 1..${maxLevel}`);
  }
  return problems;
}

/** A buff skill has buff data and no on-hit status; no other kind has buff data. */
function selfBuffProblems(skill: SkillShape): string[] {
  const buff = skill.selfBuff ?? null;
  const problems: string[] = [];
  if (skill.kind === 'buff' && buff === null) {
    problems.push(`${skill.id}: buff skill needs selfBuff`);
  }
  if (skill.kind !== undefined && skill.kind !== 'buff' && buff !== null) {
    problems.push(`${skill.id}: only a buff skill may have selfBuff`);
  }
  if (buff === null) return problems;
  if (skill.statusOnHit != null) {
    problems.push(`${skill.id}: a skill cannot have both statusOnHit and selfBuff`);
  }
  if (!(buff.durationMs > 0)) problems.push(`${skill.id}: selfBuff duration must be > 0`);
  if (!(buff.contactDamageCut > 0 && buff.contactDamageCut <= 1)) {
    problems.push(`${skill.id}: selfBuff contactDamageCut must be in (0, 1]`);
  }
  if (!(buff.invulnerabilityAddMs >= 0)) {
    problems.push(`${skill.id}: selfBuff invulnerabilityAddMs must be >= 0`);
  }
  const maxCut = buff.contactDamageCut + totalStrengthAdd(skill);
  if (!(maxCut > 0 && maxCut <= 1 + 1e-9)) {
    problems.push(`${skill.id}: selfBuff contactDamageCut at max level must be in (0, 1]`);
  }
  const maxLevel = maxLevelOf(skill);
  const fromLevel = buff.invulnerabilityFromLevel;
  if (!(Number.isInteger(fromLevel) && fromLevel >= 1 && fromLevel <= maxLevel)) {
    problems.push(`${skill.id}: selfBuff invulnerabilityFromLevel must be in 1..${maxLevel}`);
  }
  return problems;
}

/** Sum of every upgrade's `effectStrengthAdd` (what the strength gains by the last level). */
function totalStrengthAdd(skill: SkillShape): number {
  let total = 0;
  for (const upgrade of skill.upgrades ?? []) total += upgrade.effectStrengthAdd ?? 0;
  return total;
}

/** Effect upgrades only make sense on a skill that has a status or a buff to change. */
function effectUpgradeProblems(skill: SkillShape): string[] {
  const hasEffect = skill.statusOnHit != null || skill.selfBuff != null;
  const changesEffect = (skill.upgrades ?? []).some(
    (upgrade) => upgrade.effectDurationAdd !== undefined || upgrade.effectStrengthAdd !== undefined,
  );
  if (changesEffect && !hasEffect) {
    return [`${skill.id}: effect upgrades need a statusOnHit or a selfBuff`];
  }
  return [];
}

function knockbackProblems(skill: SkillShape): string[] {
  const knockback = skill.knockbackPx;
  if (knockback === undefined || (Number.isFinite(knockback) && knockback >= 0)) return [];
  return [`${skill.id}: knockbackPx must be a finite number >= 0`];
}

function timedBonusProblems(skill: SkillShape): string[] {
  const bonus = skill.timedBonus;
  if (bonus === undefined || bonus === null) return [];
  const problems: string[] = [];
  if (!(bonus.bonus > 0)) problems.push(`${skill.id}: timedBonus bonus must be > 0`);
  if (!(bonus.cooldownFraction > 0 && bonus.cooldownFraction < 1)) {
    problems.push(`${skill.id}: timedBonus cooldownFraction must be in (0, 1)`);
  }
  return problems;
}

/** Highest level of the skill (one more than its upgrades); unbounded when upgrades are unknown. */
function maxLevelOf(skill: SkillShape): number {
  return skill.upgrades === undefined ? Infinity : skill.upgrades.length + 1;
}

function familyProblems(skill: SkillShape): string[] {
  const families = skill.tags.families;
  return new Set(families).size === families.length ? [] : [`${skill.id}: duplicate family tag`];
}

function requiresProblems(skill: SkillShape, byId: ReadonlyMap<string, SkillShape>): string[] {
  const problems: string[] = [];
  if (new Set(skill.requires).size !== skill.requires.length) {
    problems.push(`${skill.id}: duplicate entry in requires`);
  }
  for (const required of skill.requires) {
    if (required === skill.id) problems.push(`${skill.id}: requires itself`);
    else if (!byId.has(required)) problems.push(`${skill.id}: requires unknown skill ${required}`);
  }
  if (requiresCycleBack(skill, byId)) problems.push(`${skill.id}: requires cycle`);
  return problems;
}

/** True if following `requires` from `skill` (not counting a direct self-reference) leads back to it. */
function requiresCycleBack(skill: SkillShape, byId: ReadonlyMap<string, SkillShape>): boolean {
  const visited = new Set<string>();
  const toVisit = skill.requires.filter((required) => required !== skill.id);
  while (toVisit.length > 0) {
    const id = toVisit.pop()!;
    if (id === skill.id) return true;
    if (visited.has(id)) continue;
    visited.add(id);
    const next = byId.get(id);
    if (next !== undefined) toVisit.push(...next.requires);
  }
  return false;
}

function evolutionProblems(skill: SkillShape, byId: ReadonlyMap<string, SkillShape>): string[] {
  const evolution = skill.evolution;
  if (evolution === null) return [];
  const problems: string[] = [];
  const other = evolution.type === 'partner' ? evolution.partner : evolution.unionWith;
  if (other === skill.id) problems.push(`${skill.id}: evolution names itself as ${evolution.type}`);
  else if (!byId.has(other))
    problems.push(`${skill.id}: evolution ${evolution.type} ${other} is unknown`);
  if (evolution.type === 'union')
    problems.push(...unionProblems(skill, byId.get(other), evolution));

  const evolved = byId.get(evolution.evolvesInto);
  if (evolution.evolvesInto === skill.id) problems.push(`${skill.id}: evolves into itself`);
  else if (evolved === undefined) {
    problems.push(`${skill.id}: evolves into unknown skill ${evolution.evolvesInto}`);
  } else if (!keepsTags(skill.tags, evolved.tags)) {
    problems.push(`${skill.id}: evolved skill ${evolved.id} does not keep its tags`);
  }
  return problems;
}

/** A union is mutual: the other skill is a union with this one, into the same skill. */
function unionProblems(
  skill: SkillShape,
  other: SkillShape | undefined,
  evolution: Extract<SkillEvolution, { type: 'union' }>,
): string[] {
  if (other === undefined || other.id === skill.id) return [];
  const back = other.evolution;
  const isMutual =
    back !== null &&
    back.type === 'union' &&
    back.unionWith === skill.id &&
    back.evolvesInto === evolution.evolvesInto;
  return isMutual ? [] : [`${skill.id}: union with ${other.id} is not mutual`];
}

/** The evolved skill keeps the damage type and element, and every family of the original. */
function keepsTags(original: SkillTags, evolved: SkillTags): boolean {
  if (original.damageType !== evolved.damageType || original.element !== evolved.element) {
    return false;
  }
  return original.families.every((family) => evolved.families.includes(family));
}
