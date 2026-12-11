import { EVOLUTIONS, type EvolutionId } from '../data/evolutions';
import { SKILLS, type SkillId } from '../data/skills';
import { findUpgrade } from '../data/upgrades';
import type { ClassEvolutionRecipe } from '../data/characters';
import type { SkillLoadout } from '../skills/SkillLoadout';
import type { EvolutionTracker } from './EvolutionTracker';
import type { PassiveSystem } from './PassiveSystem';
import { PASSIVE_IDS } from './rules/passives';

/** Every skill id, to narrow a recipe's base string to a `SkillId`. */
const SKILL_IDS = Object.keys(SKILLS) as SkillId[];

/** Highest level of an upgrade entry (skill or passive). */
export function maxLevelOf(id: string): number {
  const upgrade = findUpgrade(id);
  if (upgrade === undefined) throw new Error(`Unknown upgrade: ${id}`);
  return upgrade.maxLevel;
}

/**
 * Applies evolution recipes to the run: the loadout (skill evolutions) and the passives (passive
 * evolutions), recording each in the tracker. Used by the level-up's 4th card and the MVP chest.
 */
export class EvolutionApplier {
  constructor(
    private readonly loadout: SkillLoadout,
    private readonly passives: PassiveSystem,
    private readonly evolutions: EvolutionTracker,
  ) {}

  /** Current level of every owned skill and passive. Allocates: pick time only. */
  ownedLevels(): Record<string, number> {
    return { ...this.loadout.ownedLevels(), ...this.passives.levels() };
  }

  /**
   * True for a passive evolution, or a skill evolution whose kind has room once the base (and, for
   * a union, the partner) is gone (otherwise it could only throw). No RNG. Allocates: level-up
   * time only.
   */
  canApply(recipe: ClassEvolutionRecipe): boolean {
    const evolution = EVOLUTIONS[recipe.evolvesInto];
    if (evolution.kind !== 'skill') return true;
    const baseSkill = SKILL_IDS.find((id) => id === recipe.base);
    if (baseSkill === undefined) return false;
    if (!recipe.union) return this.loadout.canReplace(baseSkill, evolution.skill);
    const partnerSkill = SKILL_IDS.find((id) => id === recipe.partner);
    return (
      partnerSkill !== undefined && this.loadout.canMerge(baseSkill, partnerSkill, evolution.skill)
    );
  }

  /**
   * Takes the evolution and applies it to its kind: a skill evolution takes its base's loadout
   * slot (a union also removes its partner), a passive evolution zeroes its base. The skill branch
   * records the evolution only after the loadout changed, so a failure records (and retires)
   * nothing; the passive branch records first because `passives.evolve` reads the tracker.
   */
  apply(recipe: ClassEvolutionRecipe): void {
    const evolution = EVOLUTIONS[recipe.evolvesInto];
    if (evolution.kind === 'skill') {
      const baseSkill = SKILL_IDS.find((id) => id === recipe.base);
      if (baseSkill === undefined || this.loadout.find(baseSkill) === null) {
        throw new Error(`Evolution base is not an owned skill: ${recipe.base}`);
      }
      if (recipe.union) {
        const partnerSkill = SKILL_IDS.find((id) => id === recipe.partner);
        if (partnerSkill === undefined) {
          throw new Error(`Union partner is not a skill: ${recipe.partner}`);
        }
        this.loadout.mergeSkills(baseSkill, partnerSkill, evolution.skill);
      } else {
        this.loadout.replaceSkill(baseSkill, evolution.skill);
      }
      this.evolutions.take(recipe);
      return;
    }
    const base = PASSIVE_IDS.find((id) => id === recipe.base);
    if (base === undefined) throw new Error(`Evolution base is not a passive: ${recipe.base}`);
    this.evolutions.take(recipe);
    this.passives.evolve(base);
  }

  /**
   * Applies up to `max` ready recipes in plain data order (the MVP chest). Levels are read again
   * after each one, so a recipe whose base was just evolved is no longer ready. Returns the ids of
   * the evolutions applied, in order. Allocates: pick time only.
   */
  applyReady(max: number): EvolutionId[] {
    const applied: EvolutionId[] = [];
    while (applied.length < max) {
      const recipe = this.evolutions.readyInDataOrder(this.ownedLevels(), maxLevelOf, (candidate) =>
        this.canApply(candidate),
      );
      if (recipe === null) break;
      this.apply(recipe);
      applied.push(recipe.evolvesInto);
    }
    return applied;
  }
}
