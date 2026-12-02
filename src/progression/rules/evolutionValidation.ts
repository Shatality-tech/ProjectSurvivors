import type { EvolutionRecipe } from './evolution';

type EntryKind = 'skill' | 'passive';

/** The tags of a skill as the validation reads them (`SkillTags` satisfies it). */
export interface EvolutionSkillTags {
  readonly damageType: string | null;
  readonly element: string;
  readonly families: readonly string[];
}

/** An evolution as the validation sees it; a skill evolution names the skill it becomes. */
export interface EvolutionShape {
  readonly id: string;
  readonly kind: EntryKind;
  readonly skill?: string;
}

/** One class as the validation sees it: its offer-list entries (pool skills + class passives) and recipes. */
export interface EvolutionClassShape {
  readonly id: string;
  readonly entries: readonly { readonly id: string; readonly kind: EntryKind }[];
  readonly recipes: readonly EvolutionRecipe[];
}

/**
 * Checks every class's recipes: entries exist in the class, base differs from partner, no pair
 * repeats (either order), the evolution exists, its type follows the pair rule (passive + passive
 * gives a passive; skill + passive gives a skill with the skill as base; skill + skill gives a
 * skill), a union is skill + skill, and no evolution is also an offer-list entry of any class.
 * With `tagsOf` (skill id to tags, undefined for an unknown skill) it also checks each skill
 * evolution: its skill exists, is no offer-list entry, and keeps the damage type, element and
 * every family of its base.
 * One message per problem, naming the offending ids; empty when the data is sound. Allocates:
 * for unit tests of the data, not for runtime.
 */
export function evolutionDataProblems(
  classes: readonly EvolutionClassShape[],
  evolutions: readonly EvolutionShape[],
  tagsOf?: (skillId: string) => EvolutionSkillTags | undefined,
): string[] {
  const problems: string[] = [];
  const evolutionKinds = new Map<string, EntryKind>();
  const evolutionsById = new Map<string, EvolutionShape>();
  for (const evolution of evolutions) {
    evolutionKinds.set(evolution.id, evolution.kind);
    evolutionsById.set(evolution.id, evolution);
  }

  for (const character of classes) {
    const kinds = new Map<string, EntryKind>();
    for (const entry of character.entries) {
      kinds.set(entry.id, entry.kind);
      if (evolutionKinds.has(entry.id)) {
        problems.push(`${character.id}: evolution ${entry.id} is also an offer-list entry`);
      }
      for (const evolution of evolutions) {
        if (evolution.skill !== undefined && evolution.skill === entry.id) {
          problems.push(`${character.id}: evolved skill ${entry.id} is also an offer-list entry`);
        }
      }
    }
    const seenPairs = new Set<string>();
    for (const recipe of character.recipes) {
      const label = `${character.id}: recipe ${recipe.base} + ${recipe.partner}`;
      problems.push(...recipeProblems(label, recipe, kinds, evolutionKinds));
      const evolution = evolutionsById.get(recipe.evolvesInto);
      if (
        tagsOf !== undefined &&
        evolution?.kind === 'skill' &&
        kinds.get(recipe.base) === 'skill'
      ) {
        problems.push(...evolvedTagProblems(label, recipe.base, evolution, tagsOf));
      }
      const pairKey = [recipe.base, recipe.partner].sort().join('|');
      if (seenPairs.has(pairKey)) problems.push(`${label}: pair is used by two recipes`);
      seenPairs.add(pairKey);
    }
  }
  return problems;
}

/** Entry, type and union checks of one recipe. */
function recipeProblems(
  label: string,
  recipe: EvolutionRecipe,
  entryKinds: ReadonlyMap<string, EntryKind>,
  evolutionKinds: ReadonlyMap<string, EntryKind>,
): string[] {
  const problems: string[] = [];
  const baseKind = entryKinds.get(recipe.base);
  const partnerKind = entryKinds.get(recipe.partner);
  const evolutionKind = evolutionKinds.get(recipe.evolvesInto);
  if (baseKind === undefined) problems.push(`${label}: base ${recipe.base} is not in the class`);
  if (partnerKind === undefined) {
    problems.push(`${label}: partner ${recipe.partner} is not in the class`);
  }
  if (evolutionKind === undefined) {
    problems.push(`${label}: evolution ${recipe.evolvesInto} does not exist`);
  }
  if (recipe.base === recipe.partner) problems.push(`${label}: base equals partner`);
  if (baseKind === undefined || partnerKind === undefined) return problems;

  const isUnionPair = baseKind === 'skill' && partnerKind === 'skill';
  if (recipe.union && !isUnionPair) problems.push(`${label}: a union must be skill + skill`);
  if (baseKind === 'passive' && partnerKind === 'skill') {
    problems.push(`${label}: with a skill and a passive the skill must be the base`);
  }
  if (evolutionKind !== undefined) {
    const expectedKind: EntryKind =
      baseKind === 'passive' && partnerKind === 'passive' ? 'passive' : 'skill';
    if (evolutionKind !== expectedKind) {
      problems.push(`${label}: ${recipe.evolvesInto} must be a ${expectedKind}`);
    }
  }
  return problems;
}

/** The evolved skill exists and keeps every tag of its base (it may add families). */
function evolvedTagProblems(
  label: string,
  baseId: string,
  evolution: EvolutionShape,
  tagsOf: (skillId: string) => EvolutionSkillTags | undefined,
): string[] {
  const evolvedId = evolution.skill;
  const evolved = evolvedId === undefined ? undefined : tagsOf(evolvedId);
  const base = tagsOf(baseId);
  if (evolved === undefined) return [`${label}: evolved skill ${evolvedId} does not exist`];
  if (base === undefined) return [];
  const problems: string[] = [];
  if (evolved.damageType !== base.damageType) {
    problems.push(`${label}: ${evolvedId} must keep the damage type of ${baseId}`);
  }
  if (evolved.element !== base.element) {
    problems.push(`${label}: ${evolvedId} must keep the element of ${baseId}`);
  }
  for (const family of base.families) {
    if (!evolved.families.includes(family)) {
      problems.push(`${label}: ${evolvedId} must keep the ${family} family of ${baseId}`);
    }
  }
  return problems;
}

/**
 * For each class whose id is in `completeClassIds`, every entry must be the base of a recipe or
 * the base or partner of a union recipe ("every entry can evolve", classes/README section 10).
 * One message per offending entry, in entry order: `knight: entry x cannot evolve`. Classes not
 * listed are not checked. Allocates: for unit tests of the data, not for runtime.
 */
export function unevolvableEntryProblems(
  classes: readonly EvolutionClassShape[],
  completeClassIds: readonly string[],
): string[] {
  const problems: string[] = [];
  for (const character of classes) {
    if (!completeClassIds.includes(character.id)) continue;
    for (const entry of character.entries) {
      const canEvolve = character.recipes.some(
        (recipe) => recipe.base === entry.id || (recipe.union && recipe.partner === entry.id),
      );
      if (!canEvolve) problems.push(`${character.id}: entry ${entry.id} cannot evolve`);
    }
  }
  return problems;
}
