import { HEAL, UPGRADES, findUpgrade } from '../data/upgrades';
import type { Player } from '../player/Player';
import { classCatalog } from './rules/classPool';
import { createProgression } from './rules/progression';
import { HEAL_ID, pickUpgrades, type UpgradeChoice } from './rules/upgradePicks';
import { gameRng } from '../shared/rng';
import type { PassiveSystem } from './PassiveSystem';
import { getUpgradePool } from '../run/runOverrides';
import type { SkillLoadout } from '../skills/SkillLoadout';

const CHOICES_PER_LEVEL_UP = 3;

/** XP, pending level-ups and the current level-up choices; applies the chosen upgrade. */
export class ProgressionSystem {
  readonly progression = createProgression();
  /** Level-ups gained but not yet resolved by a pick. */
  pendingLevelUps = 0;
  /** The cards of the open level-up; empty when none is pending. */
  choices: readonly UpgradeChoice[] = [];

  /** Skill and class passive ids this class's level-ups may offer (shared passives always are). */
  private readonly classEntries: ReadonlySet<string>;

  constructor(
    private readonly loadout: SkillLoadout,
    private readonly passives: PassiveSystem,
    private readonly player: Player,
  ) {
    const { skillPool, classPassives } = player.character;
    this.classEntries = new Set<string>([...skillPool, ...classPassives]);
  }

  /** Adds XP; returns true while at least one level-up is pending (rolls the cards on the first). */
  addXp(amount: number): boolean {
    this.pendingLevelUps += this.progression.addXp(amount);
    if (this.pendingLevelUps > 0 && this.choices.length === 0) this.roll();
    return this.pendingLevelUps > 0;
  }

  /**
   * Applies card `index`. RangeError unless an integer within the current choices; Error if no
   * level-up is pending. Returns true if another level-up is still pending (new cards are rolled).
   */
  choose(index: number): boolean {
    if (this.pendingLevelUps <= 0) throw new Error('No level-up is pending');
    if (!Number.isInteger(index) || index < 0 || index >= this.choices.length) {
      throw new RangeError(`Invalid choice index: ${index}`);
    }
    const choice = this.choices[index]!;
    if (choice.id === HEAL_ID) {
      this.player.health.heal(HEAL.amount);
    } else {
      this.applyUpgrade(choice);
    }
    this.pendingLevelUps--;
    if (this.pendingLevelUps > 0) {
      this.roll();
      return true;
    }
    this.choices = [];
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
   * Rolls 3 cards over the class's catalog (its skills, the shared passives and its class
   * passives), narrowed by the test pool if one is set, without new skills of a kind that is full
   * (MAX_SKILLS_OF_KIND; never the case with today's skills). Filtering does not touch the RNG.
   */
  private roll(): void {
    const catalog = classCatalog(UPGRADES, this.classEntries, getUpgradePool()).filter(
      (upgrade) => upgrade.kind !== 'skill' || this.loadout.hasRoomFor(upgrade.id),
    );
    const levels = { ...this.loadout.ownedLevels(), ...this.passives.levels() };
    this.choices = pickUpgrades(catalog, levels, gameRng('upgrades'), CHOICES_PER_LEVEL_UP);
  }
}
