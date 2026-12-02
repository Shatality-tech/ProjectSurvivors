/**
 * One evolution recipe of a class: `base` and `partner` (both at max level) turn into
 * `evolvesInto`. A union merges two skills into one and frees a slot. Ids are plain strings here;
 * `data/` narrows them to its own id types.
 */
export interface EvolutionRecipe<Entry extends string = string, Evo extends string = string> {
  readonly base: Entry;
  readonly partner: Entry;
  readonly evolvesInto: Evo;
  readonly union: boolean;
}

/** An evolution the player owns and the entries it came from (the base; plus the partner for a union). */
export interface OwnedEvolution<Id extends string = string> {
  readonly id: Id;
  readonly originals: readonly string[];
}

/**
 * Entry ids that owned evolutions replaced. They are never offered again and can no longer be the
 * base of a recipe. Allocates: level-up time only.
 */
export function retiredEntries(owned: readonly OwnedEvolution[]): ReadonlySet<string> {
  const retired = new Set<string>();
  for (const evolution of owned) {
    for (const original of evolution.originals) retired.add(original);
  }
  return retired;
}

/**
 * The first recipe, in data order, that is ready, or null. With `startAfterIndex` (the index of the
 * recipe whose card the player just skipped) the scan starts right after it and wraps, so the
 * skipped recipe comes last and a base with two ready roads shows both in turn; the default -1
 * scans from the first. Ready: the evolution is not owned yet,
 * the base is still owned un-evolved at its max level, and the partner is at its max level or
 * stands behind an owned evolution (an evolved entry counts as its original, a union as both).
 * `levels` holds owned entry levels (0 or absent = not owned). A recipe for which the optional
 * `canApply` returns false is skipped, so a blocked recipe does not hide a later ready one.
 * Allocates: level-up time only.
 */
export function readyEvolution<Recipe extends EvolutionRecipe>(
  recipes: readonly Recipe[],
  levels: Readonly<Record<string, number>>,
  maxLevelOf: (id: string) => number,
  owned: readonly OwnedEvolution[],
  canApply?: (recipe: Recipe) => boolean,
  startAfterIndex = -1,
): Recipe | null {
  const retired = retiredEntries(owned);
  const isOwned = (evolutionId: string): boolean =>
    owned.some((evolution) => evolution.id === evolutionId);
  const isAtMax = (entryId: string): boolean => {
    const level = levels[entryId] ?? 0;
    return level > 0 && level >= maxLevelOf(entryId);
  };
  const count = recipes.length;
  const firstIndex = startAfterIndex >= 0 && startAfterIndex < count ? startAfterIndex + 1 : 0;
  for (let step = 0; step < count; step++) {
    const recipe = recipes[(firstIndex + step) % count]!;
    if (isOwned(recipe.evolvesInto)) continue;
    if (retired.has(recipe.base) || !isAtMax(recipe.base)) continue;
    if (!isAtMax(recipe.partner) && !retired.has(recipe.partner)) continue;
    if (canApply !== undefined && !canApply(recipe)) continue;
    return recipe;
  }
  return null;
}
