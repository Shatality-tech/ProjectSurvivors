import type { EvolutionRecipe } from './evolution';

type EntryKind = 'skill' | 'passive';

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
 * One message per problem, naming the offending ids; empty when the data is sound. Allocates:
 * for unit tests of the data, not for runtime.
 */
export function evolutionDataProblems(
  classes: readonly EvolutionClassShape[],
  evolutions: readonly { readonly id: string; readonly kind: EntryKind }[],
): string[] {
  const problems: string[] = [];
  const evolutionKinds = new Map<string, EntryKind>();
  for (const evolution of evolutions) evolutionKinds.set(evolution.id, evolution.kind);

  for (const character of classes) {
    const kinds = new Map<string, EntryKind>();
    for (const entry of character.entries) {
      kinds.set(entry.id, entry.kind);
      if (evolutionKinds.has(entry.id)) {
        problems.push(`${character.id}: evolution ${entry.id} is also an offer-list entry`);
      }
    }
    const seenPairs = new Set<string>();
    for (const recipe of character.recipes) {
      const label = `${character.id}: recipe ${recipe.base} + ${recipe.partner}`;
      problems.push(...recipeProblems(label, recipe, kinds, evolutionKinds));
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
