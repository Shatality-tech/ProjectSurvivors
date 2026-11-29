import { HEAL, UPGRADES } from '../data/upgrades';
import type { WeaponId } from '../data/weapons';
import type { Player } from '../entities/Player';
import { createProgression } from '../logic/progression';
import { HEAL_ID, pickUpgrades, type UpgradeChoice } from '../logic/upgradePicks';
import { gameRng } from '../util/rng';
import type { WeaponSystem } from './WeaponSystem';

const CHOICES_PER_LEVEL_UP = 3;

/** XP, pending level-ups and the current level-up choices; applies the chosen upgrade. */
export class ProgressionSystem {
  readonly progression = createProgression();
  /** Level-ups gained but not yet resolved by a pick. */
  pendingLevelUps = 0;
  /** The cards of the open level-up; empty when none is pending. */
  choices: readonly UpgradeChoice[] = [];

  constructor(
    private readonly weapons: WeaponSystem,
    private readonly player: Player,
  ) {}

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
    // Phase 5: new-weapon acquisition arrives then; setLevel throws for a weapon not yet owned.
    if (choice.id === HEAL_ID) {
      this.player.health.heal(HEAL.amount);
    } else {
      this.weapons.setLevel(choice.id as WeaponId, choice.level);
    }
    this.pendingLevelUps--;
    if (this.pendingLevelUps > 0) {
      this.roll();
      return true;
    }
    this.choices = [];
    return false;
  }

  private roll(): void {
    this.choices = pickUpgrades(
      UPGRADES,
      this.weapons.ownedLevels(),
      gameRng(),
      CHOICES_PER_LEVEL_UP,
    );
  }
}
