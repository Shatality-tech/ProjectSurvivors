import type { CardId } from '../data/cards';
import type { EvolutionId } from '../data/evolutions';
import {
  HEAL,
  LEVEL_UP_CONTROLS,
  OFFER_WEIGHTS,
  SLOT_CAPS,
  UPGRADES,
  findUpgrade,
} from '../data/upgrades';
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
import { CardSystem } from './CardSystem';
import { EvolutionApplier, maxLevelOf } from './EvolutionApplier';
import type { EvolutionTracker } from './EvolutionTracker';
import type { PassiveSystem } from './PassiveSystem';
import { getUpgradePool } from '../run/runOverrides';
import type { SkillLoadout } from '../skills/SkillLoadout';

/** How many ready evolutions an MVP chest applies at most. */
const MVP_MAX_EVOLUTIONS = 2;

/** Card index of the highlighted evolution card (after the normal cards). */
const EVOLUTION_CARD_INDEX = CHOICES_PER_LEVEL_UP;

/** XP, pending level-ups and the current level-up choices; applies the chosen upgrade. */
export class ProgressionSystem {
  readonly progression = createProgression();
  /** Level-ups gained but not yet resolved by a pick. */
  pendingLevelUps = 0;
  /** Treasure-chest picks opened but not yet resolved; they come after the pending level-ups. */
  pendingChestPicks = 0;
  /** MVP chests opened but not yet resolved by a card pick; they come after the level-ups and chest picks. */
  pendingMvpPicks = 0;
  /** The monster cards of the open MVP pick; empty while another pick (or none) shows. */
  cardChoices: readonly CardId[] = [];
  /** Evolutions the open MVP pick applied when it was shown. */
  mvpEvolved: readonly EvolutionId[] = [];
  /** The cards of the open level-up; empty when none is pending (and on an MVP pick). */
  choices: readonly UpgradeChoice[] = [];
  /** The recipe offered as the extra 4th card of the open level-up, or null. */
  evolutionChoice: ClassEvolutionRecipe | null = null;
  /** Rerolls, banishes and the banished entries of this run (a new system per run resets them). */
  readonly controls = new LevelUpControls(LEVEL_UP_CONTROLS);

  /** Which kind of pick is showing: a level-up or chest pick, an MVP card pick, or none. */
  private showing: 'upgrade' | 'mvp' | null = null;
  /** The boss card of the MVP chest being (or about to be) shown. */
  private mvpBossCard: CardId | null = null;

  /** Applies evolution recipes (the level-up's 4th card and the MVP chest). */
  private readonly applier: EvolutionApplier;
  /** The monster cards owned this run. */
  readonly cards: CardSystem;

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
    this.applier = new EvolutionApplier(loadout, passives, evolutions);
    this.cards = new CardSystem(passives);
    const { skillPool, classPassives, sharedPassives } = player.character;
    this.classEntries = new Set<string>([...skillPool, ...classPassives]);
    this.sharedPassives = sharedPassives;
  }

  /** Adds XP; returns true while at least one level-up is pending (rolls the cards on the first). */
  addXp(amount: number): boolean {
    this.pendingLevelUps += this.progression.addXp(amount);
    if (this.pendingLevelUps > 0 && this.showing === null) this.roll();
    return this.pendingLevelUps > 0;
  }

  /**
   * Queues a treasure-chest pick: the same 3 cards (plus a ready evolution) as a level-up, but no
   * level, XP or stat point. Rolls the cards if none are showing; a pick already open keeps its
   * cards and the chest pick follows it.
   */
  queueChestPick(): void {
    this.pendingChestPicks++;
    if (this.showing === null) this.roll();
  }

  /**
   * Queues the MVP chest pick of a stage boss whose card is `bossCard`: after any pending level-ups
   * and chest picks it applies up to two ready evolutions and offers the cards (see `roll`). A pick
   * already open keeps its cards.
   */
  openMvpChest(bossCard: CardId | null): void {
    this.mvpBossCard = bossCard;
    this.pendingMvpPicks++;
    if (this.showing === null) this.roll();
  }

  /**
   * Drops every queued MVP pick (a stage jump): an open MVP pick closes, with its evolutions
   * already applied. Another pending pick, if any, shows next.
   */
  dropMvpPicks(): void {
    this.pendingMvpPicks = 0;
    if (this.showing !== 'mvp') return;
    this.showing = null;
    this.cardChoices = [];
    this.mvpEvolved = [];
    if (this.isPickOpen()) this.roll();
  }

  /** True while the open pick is an MVP chest's card pick. */
  get isMvpPick(): boolean {
    return this.showing === 'mvp';
  }

  /** True while the open pick is a chest pick (no level-up is pending, a chest pick is). */
  get isChestPick(): boolean {
    return this.showing !== 'mvp' && this.pendingLevelUps === 0 && this.pendingChestPicks > 0;
  }

  /**
   * Applies card `index`; index 3 is the evolution card, valid only while one is offered. On an
   * MVP pick `index` is one of its monster cards. RangeError unless an integer within the current
   * cards; Error if no pick is pending. Returns true if another pick (level-up, then chest pick,
   * then MVP pick) is still pending (new cards are rolled).
   */
  choose(index: number): boolean {
    if (!this.isPickOpen()) throw new Error('No level-up is pending');
    if (this.showing === 'mvp') {
      if (!Number.isInteger(index) || index < 0 || index >= this.cardChoices.length) {
        throw new RangeError(`Invalid choice index: ${index}`);
      }
      this.cards.take(this.cardChoices[index]!);
      this.pendingMvpPicks--;
      return this.finishPick();
    }
    if (index === EVOLUTION_CARD_INDEX && this.evolutionChoice !== null) {
      this.applier.apply(this.evolutionChoice);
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
    return this.finishPick();
  }

  /** After a pick: rolls the next pending one (true) or clears the overlay's cards (false). */
  private finishPick(): boolean {
    if (this.isPickOpen()) {
      this.roll();
      return true;
    }
    this.showing = null;
    this.choices = [];
    this.evolutionChoice = null;
    this.cardChoices = [];
    this.mvpEvolved = [];
    return false;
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
   * extra card (no RNG either). With only MVP picks pending it instead applies up to two ready
   * evolutions (here, not when the chest opens, so they never change a recipe under an open
   * level-up's 4th card) and draws the monster cards.
   */
  private roll(): void {
    if (this.pendingLevelUps + this.pendingChestPicks === 0) {
      this.rollMvpPick();
      return;
    }
    this.showing = 'upgrade';
    this.cardChoices = [];
    this.mvpEvolved = [];
    const levels = this.offerLevels();
    this.choices = pickUpgrades(
      this.offerCatalog(),
      levels,
      gameRng('upgrades'),
      CHOICES_PER_LEVEL_UP,
      OFFER_WEIGHTS,
    );
    this.evolutionChoice = this.evolutions.ready(levels, maxLevelOf, (recipe) =>
      this.applier.canApply(recipe),
    );
  }

  /** Shows the MVP chest: applies the ready evolutions, then offers the boss card and others. */
  private rollMvpPick(): void {
    this.showing = 'mvp';
    this.mvpEvolved = this.applier.applyReady(MVP_MAX_EVOLUTIONS);
    this.cardChoices = this.cards.offer(this.mvpBossCard);
    this.choices = [];
    this.evolutionChoice = null;
    if (this.cardChoices.length > 0) return;
    // Every card is owned: nothing to pick, so resolve at once (the evolutions stay applied).
    this.pendingMvpPicks--;
    this.finishPick();
  }

  /**
   * Redraws the 3 normal cards with the level-up roll's rules (one draw on the `upgrades` stream).
   * The evolution card stays and is not counted as skipped. False, with no draw, when no reroll is
   * left, and on an MVP pick (no cards to redraw). Error if no pick is pending (a chest pick counts).
   */
  reroll(): boolean {
    if (!this.isPickOpen()) throw new Error('No level-up is pending');
    if (this.showing === 'mvp') return false;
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
   * False, changing nothing, for an index outside 0..2, a Heal card, no banish left or an MVP pick.
   * Error if no level-up is pending. Owned levels are untouched.
   */
  banish(index: number): boolean {
    if (!this.isPickOpen()) throw new Error('No level-up is pending');
    if (this.showing === 'mvp') return false;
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

  /** True while a level-up, a chest pick or an MVP pick waits for a card. */
  isPickOpen(): boolean {
    return this.pendingLevelUps + this.pendingChestPicks + this.pendingMvpPicks > 0;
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
    return this.applier.ownedLevels();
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
