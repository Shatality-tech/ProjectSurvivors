import { EVOLUTIONS } from '../data/evolutions';
import {
  HEAL,
  LEVEL_UP_CONTROLS,
  OFFER_WEIGHTS,
  SLOT_CAPS,
  UPGRADES,
  findUpgrade,
} from '../data/upgrades';
import { PASSIVE_IDS } from './rules/passives';
import { SKILLS, type SkillId } from '../data/skills';
import type { Player } from '../player/Player';
import { classCatalog } from './rules/classPool';
import { createProgression } from './rules/progression';
import {
  CHOICES_PER_LEVEL_UP,
  HEAL_ID,
  pickReplacement,
  pickUpgrades,
  rerollChoices,
  type UpgradeChoice,
  type UpgradeOption,
} from './rules/upgradePicks';
import {
  activeSlotsUsed,
  passiveSlotsUsed,
  withinSlotCaps,
  type SlotUsage,
} from './rules/slotCaps';
import { LevelUpControls } from './rules/levelUpControls';
import { gameRng } from '../shared/rng';
import type { ClassEvolutionRecipe } from '../data/characters';
import type { EvolutionTracker } from './EvolutionTracker';
import type { PassiveSystem } from './PassiveSystem';
import { getUpgradePool } from '../run/runOverrides';
import type { SkillLoadout } from '../skills/SkillLoadout';

/** Every skill id, to narrow a recipe's base string to a `SkillId`. */
const SKILL_IDS = Object.keys(SKILLS) as SkillId[];

/** Card index of the highlighted evolution card (after the normal cards). */
const EVOLUTION_CARD_INDEX = CHOICES_PER_LEVEL_UP;

/** XP, pending level-ups and the current level-up choices; applies the chosen upgrade. */
export class ProgressionSystem {
  readonly progression = createProgression();
  /** Level-ups gained but not yet resolved by a pick. */
  pendingLevelUps = 0;
  /** Treasure-chest picks opened but not yet resolved; they come after the pending level-ups. */
  pendingChestPicks = 0;
  /** The cards of the open level-up; empty when none is pending. */
  choices: readonly UpgradeChoice[] = [];
  /** The recipe offered as the extra 4th card of the open level-up, or null. */
  evolutionChoice: ClassEvolutionRecipe | null = null;
  /** Rerolls, banishes and the banished entries of this run (a new system per run resets them). */
  readonly controls = new LevelUpControls(LEVEL_UP_CONTROLS);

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
   * Queues a treasure-chest pick: the same 3 cards (plus a ready evolution) as a level-up, but no
   * level, XP or stat point. Rolls the cards if none are showing; a pick already open keeps its
   * cards and the chest pick follows it.
   */
  queueChestPick(): void {
    this.pendingChestPicks++;
    if (this.choices.length === 0) this.roll();
  }

  /** True while the open pick is a chest pick (no level-up is pending, a chest pick is). */
  get isChestPick(): boolean {
    return this.pendingLevelUps === 0 && this.pendingChestPicks > 0;
  }

  /**
   * Applies card `index`; index 3 is the evolution card, valid only while one is offered.
   * RangeError unless an integer within the current cards; Error if no pick is pending.
   * Returns true if another pick (level-up, then chest pick) is still pending (new cards are rolled).
   */
  choose(index: number): boolean {
    if (!this.isPickOpen()) throw new Error('No level-up is pending');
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
      // Passing on a ready evolution makes the next offer show the next ready recipe.
      if (this.evolutionChoice !== null) this.evolutions.skip(this.evolutionChoice);
    }
    // Level-ups first, then chest picks (a chest opened mid-sequence waits its turn).
    if (this.pendingLevelUps > 0) this.pendingLevelUps--;
    else this.pendingChestPicks--;
    if (this.isPickOpen()) {
      this.roll();
      return true;
    }
    this.choices = [];
    this.evolutionChoice = null;
    return false;
  }

  /**
   * True for a passive evolution, or a skill evolution whose kind has room once the base (and, for
   * a union, the partner) is gone (otherwise it could only throw). No RNG. Allocates: level-up
   * time only.
   */
  private canApplyEvolution(recipe: ClassEvolutionRecipe): boolean {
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
  private applyEvolution(recipe: ClassEvolutionRecipe): void {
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
   * them, the shared passives), narrowed by the test pool if one is set, without banished entries, without new skills of a kind that is full
   * (MAX_SKILLS_OF_KIND; never the case with today's skills), without entries an evolution
   * replaced and without new skills or passives once their slots are full (SLOT_CAPS; the
   * evolution card is never blocked). Filtering does not touch the RNG. Owned entries weigh more (OFFER_WEIGHTS). Then looks for a ready evolution recipe for the
   * extra card (no RNG either).
   */
  private roll(): void {
    const levels = this.offerLevels();
    this.choices = pickUpgrades(
      this.offerCatalog(),
      levels,
      gameRng('upgrades'),
      CHOICES_PER_LEVEL_UP,
      OFFER_WEIGHTS,
    );
    this.evolutionChoice = this.evolutions.ready(levels, maxLevelOf, (recipe) =>
      this.canApplyEvolution(recipe),
    );
  }

  /**
   * Redraws the 3 normal cards with the level-up roll's rules (one draw on the `upgrades` stream).
   * The evolution card stays and is not counted as skipped. False, with no draw, when no reroll is
   * left. Error if no pick is pending (a chest pick counts).
   */
  reroll(): boolean {
    if (!this.isPickOpen()) throw new Error('No level-up is pending');
    if (!this.controls.spendReroll()) return false;
    this.choices = rerollChoices(
      this.offerCatalog(),
      this.offerLevels(),
      gameRng('upgrades'),
      OFFER_WEIGHTS,
    );
    return true;
  }

  /**
   * Banishes the entry on normal card `index` for the rest of the run and replaces only that card
   * (one draw over the catalog minus the other two shown entries; Heal if nothing is left).
   * False, changing nothing, for an index outside 0..2, a Heal card or no banish left. Error if no
   * level-up is pending. Owned levels are untouched.
   */
  banish(index: number): boolean {
    if (!this.isPickOpen()) throw new Error('No level-up is pending');
    if (!Number.isInteger(index) || index < 0 || index >= CHOICES_PER_LEVEL_UP) return false;
    const banished = this.choices[index];
    if (banished === undefined || banished.id === HEAL_ID) return false;
    if (!this.controls.banish(banished.id)) return false;
    const otherShownIds = this.choices
      .filter((_choice, cardIndex) => cardIndex !== index)
      .map((choice) => choice.id);
    const replacement = pickReplacement(
      this.offerCatalog(),
      this.offerLevels(),
      otherShownIds,
      gameRng('upgrades'),
      OFFER_WEIGHTS,
    );
    this.choices = this.choices.map((choice, cardIndex) =>
      cardIndex === index ? replacement : choice,
    );
    return true;
  }

  /** True while a level-up or a chest pick waits for a card. */
  isPickOpen(): boolean {
    return this.pendingLevelUps + this.pendingChestPicks > 0;
  }

  /** Slots in use: active (owned skills minus the free one) and passive (incl. passive evolutions). Allocates: level-up and pick time only. */
  slotUsage(): SlotUsage {
    return {
      active: activeSlotsUsed(this.loadout.ownedCount),
      passive: passiveSlotsUsed(this.passives.levels(), this.evolutions.ownedPassiveCount()),
    };
  }

  /** Current level of every owned skill and passive. Allocates: level-up time only. */
  private offerLevels(): Record<string, number> {
    return { ...this.loadout.ownedLevels(), ...this.passives.levels() };
  }

  /** Entries the offers draw from, after the class, retired, banished, full-kind and slot-cap filters. */
  private offerCatalog(): UpgradeOption[] {
    const retired = this.evolutions.retired();
    const available = classCatalog(
      UPGRADES,
      this.classEntries,
      getUpgradePool(),
      this.sharedPassives,
    ).filter(
      (upgrade) =>
        !retired.has(upgrade.id) &&
        !this.controls.banished.has(upgrade.id) &&
        (upgrade.kind !== 'skill' || this.loadout.hasRoomFor(upgrade.id)),
    );
    return withinSlotCaps(available, this.offerLevels(), this.slotUsage(), SLOT_CAPS);
  }
}

/** Highest level of an upgrade entry (skill or passive). */
function maxLevelOf(id: string): number {
  const upgrade = findUpgrade(id);
  if (upgrade === undefined) throw new Error(`Unknown upgrade: ${id}`);
  return upgrade.maxLevel;
}
