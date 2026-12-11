import type { ClassEvolutionRecipe } from '../data/characters';
import { EVOLUTIONS, type EvolutionId } from '../data/evolutions';
import type { RestRegen } from '../player/rules/regen';
import type { StatModifier } from '../skills/rules/skillStats';
import type { PassiveId } from './rules/passives';
import { readyEvolution, retiredEntries, type OwnedEvolution } from './rules/evolution';

/** What the owned passive evolutions add to the run (see `EvolutionTracker.passiveEffects`). */
export interface PassiveEvolutionEffects {
  /** Base passive levels that still count although the base is retired. */
  readonly keptLevels: Partial<Record<PassiveId, number>>;
  /** Stat modifiers for the skill pipeline. */
  readonly skillModifiers: StatModifier[];
  /** Fraction added to the move speed multiplier sum. */
  readonly moveSpeedBonus: number;
}

/**
 * The evolutions the player owns this run: the one source of truth that the passive and
 * progression systems both read. Built from the class's recipes; Phaser-free.
 */
export class EvolutionTracker {
  private readonly ownedEvolutions: OwnedEvolution<EvolutionId>[] = [];

  /** Index in `recipes` of the recipe whose card was skipped last, or -1; `take` clears it. */
  private skippedIndex = -1;

  constructor(private readonly recipes: readonly ClassEvolutionRecipe[]) {}

  /** Evolutions owned so far, in the order taken. */
  owned(): readonly OwnedEvolution<EvolutionId>[] {
    return this.ownedEvolutions;
  }

  /** Number of owned evolutions that are passives; each holds its base passive's slot. */
  ownedPassiveCount(): number {
    let count = 0;
    for (const owned of this.ownedEvolutions) {
      if (EVOLUTIONS[owned.id].kind === 'passive') count++;
    }
    return count;
  }

  /** Entry ids replaced by owned evolutions. Allocates: level-up time only. */
  retired(): ReadonlySet<string> {
    return retiredEntries(this.ownedEvolutions);
  }

  /**
   * The next ready recipe of the class that `canApply` accepts (default: any), or null: the first
   * in data order, or the first after the one just skipped (see `readyEvolution`).
   */
  ready(
    levels: Readonly<Record<string, number>>,
    maxLevelOf: (id: string) => number,
    canApply?: (recipe: ClassEvolutionRecipe) => boolean,
  ): ClassEvolutionRecipe | null {
    return readyEvolution(
      this.recipes,
      levels,
      maxLevelOf,
      this.ownedEvolutions,
      canApply,
      this.skippedIndex,
    );
  }

  /**
   * Like `ready`, but always the first ready recipe in plain data order: it ignores (and leaves
   * alone) the skip memory. The MVP chest uses it, so passing on a card never changes what it applies. (Taking an
   * evolution, `take`, does clear the skip memory: that is kept.)
   */
  readyInDataOrder(
    levels: Readonly<Record<string, number>>,
    maxLevelOf: (id: string) => number,
    canApply?: (recipe: ClassEvolutionRecipe) => boolean,
  ): ClassEvolutionRecipe | null {
    return readyEvolution(this.recipes, levels, maxLevelOf, this.ownedEvolutions, canApply);
  }

  /** Remembers that the player passed on `recipe`'s card, so the next offer rotates to the next ready recipe. */
  skip(recipe: ClassEvolutionRecipe): void {
    this.skippedIndex = this.recipes.indexOf(recipe);
  }

  /** Records that the player took `recipe`'s evolution; its base (and a union's partner) retire. */
  take(recipe: ClassEvolutionRecipe): void {
    const originals = recipe.union ? [recipe.base, recipe.partner] : [recipe.base];
    this.ownedEvolutions.push({ id: recipe.evolvesInto, originals });
    this.skippedIndex = -1;
  }

  /** True if the evolution is owned. */
  ownsEvolution(id: string): boolean {
    return this.ownedEvolutions.some((evolution) => evolution.id === id);
  }

  /** The rest regen granted by an owned passive evolution, or null. */
  restRegen(): RestRegen | null {
    for (const evolution of this.ownedEvolutions) {
      const definition = EVOLUTIONS[evolution.id];
      if (definition.kind === 'passive' && definition.restRegen !== null) {
        return definition.restRegen;
      }
    }
    return null;
  }

  /**
   * The combined effect of the owned passive evolutions: kept base levels, skill modifiers and move
   * speed bonus. `intPoints` (effective INT points) raises the flat add of the modifiers of an
   * evolution with `intDamageAddPerPoint` (Enchant Blade); those rows are new objects, `EVOLUTIONS`
   * is never mutated. Allocates: pick time only.
   */
  passiveEffects(intPoints = 0): PassiveEvolutionEffects {
    const keptLevels: Partial<Record<PassiveId, number>> = {};
    const skillModifiers: StatModifier[] = [];
    let moveSpeedBonus = 0;
    for (const evolution of this.ownedEvolutions) {
      const definition = EVOLUTIONS[evolution.id];
      if (definition.kind !== 'passive') continue;
      const base = evolution.originals[0] as PassiveId;
      if (definition.keptBaseLevel > 0) keptLevels[base] = definition.keptBaseLevel;
      const extraAdd = definition.intDamageAddPerPoint * intPoints;
      for (const row of definition.skillModifiers) {
        skillModifiers.push(
          row.add > 0 && extraAdd > 0 ? { ...row, add: row.add + extraAdd } : row,
        );
      }
      moveSpeedBonus += definition.moveSpeedBonus;
    }
    return { keptLevels, skillModifiers, moveSpeedBonus };
  }
}
