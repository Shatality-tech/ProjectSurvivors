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

  constructor(private readonly recipes: readonly ClassEvolutionRecipe[]) {}

  /** Evolutions owned so far, in the order taken. */
  owned(): readonly OwnedEvolution<EvolutionId>[] {
    return this.ownedEvolutions;
  }

  /** Entry ids replaced by owned evolutions. Allocates: level-up time only. */
  retired(): ReadonlySet<string> {
    return retiredEntries(this.ownedEvolutions);
  }

  /** The first ready recipe of the class that `canApply` accepts (default: any), or null (see `readyEvolution`). */
  ready(
    levels: Readonly<Record<string, number>>,
    maxLevelOf: (id: string) => number,
    canApply?: (recipe: ClassEvolutionRecipe) => boolean,
  ): ClassEvolutionRecipe | null {
    return readyEvolution(this.recipes, levels, maxLevelOf, this.ownedEvolutions, canApply);
  }

  /** Records that the player took `recipe`'s evolution; its base (and a union's partner) retire. */
  take(recipe: ClassEvolutionRecipe): void {
    const originals = recipe.union ? [recipe.base, recipe.partner] : [recipe.base];
    this.ownedEvolutions.push({ id: recipe.evolvesInto, originals });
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
   * speed bonus. Allocates: pick time only.
   */
  passiveEffects(): PassiveEvolutionEffects {
    const keptLevels: Partial<Record<PassiveId, number>> = {};
    const skillModifiers: StatModifier[] = [];
    let moveSpeedBonus = 0;
    for (const evolution of this.ownedEvolutions) {
      const definition = EVOLUTIONS[evolution.id];
      if (definition.kind !== 'passive') continue;
      const base = evolution.originals[0] as PassiveId;
      if (definition.keptBaseLevel > 0) keptLevels[base] = definition.keptBaseLevel;
      skillModifiers.push(...definition.skillModifiers);
      moveSpeedBonus += definition.moveSpeedBonus;
    }
    return { keptLevels, skillModifiers, moveSpeedBonus };
  }
}
