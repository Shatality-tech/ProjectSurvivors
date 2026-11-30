import type { SkillStats } from './skillStats';
import type { SkillEvolution, SkillKind, SkillStatusOnHit, SkillTags } from './skillTypes';

/** The parts of a skill definition that `skillDataProblems` checks. `SkillDef` satisfies it. */
export interface SkillShape {
  readonly id: string;
  readonly tags: SkillTags;
  /** Skills that must be owned before this one is offered. */
  readonly requires: readonly string[];
  readonly evolution: SkillEvolution | null;
  /** The checks that need these are skipped when they are absent. */
  readonly kind?: SkillKind;
  readonly base?: Pick<SkillStats, 'area'>;
  readonly upgrades?: readonly unknown[];
  readonly statusOnHit?: SkillStatusOnHit | null;
}

/**
 * Checks the links between skills: tags, prerequisites (`requires`) and evolutions. Returns one
 * message per problem, prefixed with the skill id, or an empty list when the data is sound.
 * Pure and allocating; meant for unit tests of the skill table, not for runtime.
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
    problems.push(...strikeProblems(skill));
  }
  return problems;
}

/** A strike skill needs a splash area; an on-hit status needs a sane chance, duration and level. */
function strikeProblems(skill: SkillShape): string[] {
  const problems: string[] = [];
  if (skill.kind === 'strike' && !(skill.base !== undefined && skill.base.area > 0)) {
    problems.push(`${skill.id}: strike skill needs base area > 0`);
  }
  const status = skill.statusOnHit;
  if (status === undefined || status === null) return problems;
  if (!(status.chancePercent > 0 && status.chancePercent <= 100)) {
    problems.push(`${skill.id}: statusOnHit chance must be in (0, 100]`);
  }
  if (!(status.durationMs > 0)) problems.push(`${skill.id}: statusOnHit duration must be > 0`);
  const maxLevel = skill.upgrades === undefined ? Infinity : skill.upgrades.length + 1;
  if (!(
    Number.isInteger(status.fromLevel) &&
    status.fromLevel >= 1 &&
    status.fromLevel <= maxLevel
  )) {
    problems.push(`${skill.id}: statusOnHit fromLevel must be in 1..${maxLevel}`);
  }
  return problems;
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
