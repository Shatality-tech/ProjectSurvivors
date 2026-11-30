import { HEAL, UPGRADES, findUpgrade } from '../data/upgrades';
import type { Player } from '../player/Player';
import { createProgression } from './rules/progression';
import { HEAL_ID, pickUpgrades, type UpgradeChoice } from './rules/upgradePicks';
import { gameRng } from '../shared/rng';
import type { PassiveSystem } from './PassiveSystem';
import { getUpgradePool } from '../run/runOverrides';
import type { WeaponLoadout } from '../weapons/WeaponLoadout';

const CHOICES_PER_LEVEL_UP = 3;

/** XP, pending level-ups and the current level-up choices; applies the chosen upgrade. */
export class ProgressionSystem {
  readonly progression = createProgression();
  /** Level-ups gained but not yet resolved by a pick. */
  pendingLevelUps = 0;
  /** The cards of the open level-up; empty when none is pending. */
  choices: readonly UpgradeChoice[] = [];

  constructor(
    private readonly loadout: WeaponLoadout,
    private readonly passives: PassiveSystem,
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

  /** Weapon at level 1 = acquire it, higher = level it up; passive = set its level. */
  private applyUpgrade(choice: UpgradeChoice): void {
    const upgrade = findUpgrade(choice.id);
    if (upgrade === undefined) throw new Error(`Unknown upgrade: ${choice.id}`);
    if (upgrade.kind === 'weapon') {
      if (choice.level === 1) this.loadout.addWeapon(upgrade.id);
      else this.loadout.setLevel(upgrade.id, choice.level);
    } else {
      this.passives.setLevel(upgrade.id, choice.level);
    }
  }

  /**
   * Rolls 3 cards over the catalog, restricted to the test pool if one is set. Filtering does not
   * touch the RNG, so a narrowed pool consumes random numbers exactly like the full catalog.
   */
  private roll(): void {
    const pool = getUpgradePool();
    const catalog = pool === null ? UPGRADES : UPGRADES.filter((upgrade) => pool.has(upgrade.id));
    const levels = { ...this.loadout.ownedLevels(), ...this.passives.levels() };
    this.choices = pickUpgrades(catalog, levels, gameRng(), CHOICES_PER_LEVEL_UP);
  }
}
