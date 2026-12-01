import { EVOLUTIONS } from '../data/evolutions';
import { HEAL, OFFER_WEIGHTS, UPGRADES, findUpgrade } from '../data/upgrades';
import { PASSIVE_IDS } from './rules/passives';
import type { Player } from '../player/Player';
import { classCatalog } from './rules/classPool';
import { createProgression } from './rules/progression';
import { HEAL_ID, pickUpgrades, type UpgradeChoice } from './rules/upgradePicks';
import { gameRng } from '../shared/rng';
import type { ClassEvolutionRecipe } from '../data/characters';
import type { EvolutionTracker } from './EvolutionTracker';
import type { PassiveSystem } from './PassiveSystem';
import { getUpgradePool } from '../run/runOverrides';
import type { SkillLoadout } from '../skills/SkillLoadout';

const CHOICES_PER_LEVEL_UP = 3;
/** Card index of the highlighted evolution card (after the normal cards). */
const EVOLUTION_CARD_INDEX = CHOICES_PER_LEVEL_UP;

/** XP, pending level-ups and the current level-up choices; applies the chosen upgrade. */
export class ProgressionSystem {
  readonly progression = createProgression();
  /** Level-ups gained but not yet resolved by a pick. */
  pendingLevelUps = 0;
  /** The cards of the open level-up; empty when none is pending. */
  choices: readonly UpgradeChoice[] = [];
  /** The recipe offered as the extra 4th card of the open level-up, or null. */
  evolutionChoice: ClassEvolutionRecipe | null = null;

  /** Skill and class passive ids this class's level-ups may offer. */
  private readonly classEntries: ReadonlySet<string>;
  /** True if this class's level-ups also offer the shared passives. */
  private readonly sharedPassives: boolean;

  constructor(
    private readonly loadout: SkillLoadout,
    private readonly passives: PassiveSystem,
    private readonly player: Player,
    private readonly evolutions: EvolutionTracker,
  ) {
    const { skillPool, classPassives, sharedPassives } = player.character;
    this.classEntries = new Set<string>([...skillPool, ...classPassives]);
    this.sharedPassives = sharedPassives;
  }

  /** Adds XP; returns true while at least one level-up is pending (rolls the cards on the first). */
  addXp(amount: number): boolean {
    this.pendingLevelUps += this.progression.addXp(amount);
    if (this.pendingLevelUps > 0 && this.choices.length === 0) this.roll();
    return this.pendingLevelUps > 0;
  }

  /**
   * Applies card `index`; index 3 is the evolution card, valid only while one is offered.
   * RangeError unless an integer within the current cards; Error if no level-up is pending.
   * Returns true if another level-up is still pending (new cards are rolled).
   */
  choose(index: number): boolean {
    if (this.pendingLevelUps <= 0) throw new Error('No level-up is pending');
    if (index === EVOLUTION_CARD_INDEX && this.evolutionChoice !== null) {
      this.applyEvolution(this.evolutionChoice);
    } else {
      if (!Number.isInteger(index) || index < 0 || index >= this.choices.length) {
        throw new RangeError(`Invalid choice index: ${index}`);
      }
      const choice = this.choices[index]!;
      if (choice.id === HEAL_ID) {
        this.player.health.heal(HEAL.amount);
      } else {
        this.applyUpgrade(choice);
      }
    }
    this.pendingLevelUps--;
    if (this.pendingLevelUps > 0) {
      this.roll();
      return true;
    }
    this.choices = [];
    this.evolutionChoice = null;
    return false;
  }

  /** Takes the evolution: records it, then applies it to its kind (passive: the base is replaced). */
  private applyEvolution(recipe: ClassEvolutionRecipe): void {
    // Check the kind first: an unsupported evolution must not retire its base or be recorded.
    if (EVOLUTIONS[recipe.evolvesInto].kind !== 'passive') {
      throw new Error(`Skill evolutions are not supported yet: ${recipe.evolvesInto}`);
    }
    const base = PASSIVE_IDS.find((id) => id === recipe.base);
    if (base === undefined) throw new Error(`Evolution base is not a passive: ${recipe.base}`);
    this.evolutions.take(recipe);
    this.passives.evolve(base);
  }

  /** Skill at level 1 = acquire it, higher = level it up; passive = set its level. */
  private applyUpgrade(choice: UpgradeChoice): void {
    const upgrade = findUpgrade(choice.id);
    if (upgrade === undefined) throw new Error(`Unknown upgrade: ${choice.id}`);
    if (upgrade.kind === 'skill') {
      if (choice.level === 1) this.loadout.addSkill(upgrade.id);
      else this.loadout.setLevel(upgrade.id, choice.level);
    } else {
      this.passives.setLevel(upgrade.id, choice.level);
    }
  }

  /**
   * Rolls 3 cards over the class's catalog (its skills, its class passives and, if the class has
   * them, the shared passives), narrowed by the test pool if one is set, without new skills of a kind that is full
   * (MAX_SKILLS_OF_KIND; never the case with today's skills) and without entries an evolution
   * replaced. Filtering does not touch the RNG. Owned entries weigh more (OFFER_WEIGHTS). Then looks for a ready evolution recipe for the
   * extra card (no RNG either).
   */
  private roll(): void {
    const retired = this.evolutions.retired();
    const catalog = classCatalog(
      UPGRADES,
      this.classEntries,
      getUpgradePool(),
      this.sharedPassives,
    ).filter(
      (upgrade) =>
        !retired.has(upgrade.id) &&
        (upgrade.kind !== 'skill' || this.loadout.hasRoomFor(upgrade.id)),
    );
    const levels = { ...this.loadout.ownedLevels(), ...this.passives.levels() };
    this.choices = pickUpgrades(
      catalog,
      levels,
      gameRng('upgrades'),
      CHOICES_PER_LEVEL_UP,
      OFFER_WEIGHTS,
    );
    this.evolutionChoice = this.evolutions.ready(levels, maxLevelOf);
  }
}

/** Highest level of an upgrade entry (skill or passive). */
function maxLevelOf(id: string): number {
  const upgrade = findUpgrade(id);
  if (upgrade === undefined) throw new Error(`Unknown upgrade: ${id}`);
  return upgrade.maxLevel;
}
