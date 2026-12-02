import { HEAL_ID } from './upgradePicks';

/** Starting counts of the level-up controls. */
export interface LevelUpControlCounts {
  readonly rerolls: number;
  readonly banishes: number;
}

/**
 * The run's reroll and banish budget and the set of banished entries. One instance per run, so a
 * restart starts fresh. Spending is all-or-nothing: a refused call changes nothing.
 */
export class LevelUpControls {
  private rerolls: number;
  private banishes: number;
  private readonly banishedIds = new Set<string>();

  constructor(counts: LevelUpControlCounts) {
    this.rerolls = counts.rerolls;
    this.banishes = counts.banishes;
  }

  /** Rerolls still available. */
  get rerollsLeft(): number {
    return this.rerolls;
  }

  /** Banishes still available. */
  get banishesLeft(): number {
    return this.banishes;
  }

  /** Entries banished this run, in banish order. */
  get banished(): ReadonlySet<string> {
    return this.banishedIds;
  }

  /** Spends one reroll; false (nothing changes) when none is left. */
  spendReroll(): boolean {
    if (this.rerolls <= 0) return false;
    this.rerolls--;
    return true;
  }

  /**
   * Banishes entry `id` and spends one banish. False (nothing changes) when none is left, for the
   * Heal card, or for an entry that is already banished.
   */
  banish(id: string): boolean {
    if (this.banishes <= 0 || id === HEAL_ID || this.banishedIds.has(id)) return false;
    this.banishedIds.add(id);
    this.banishes--;
    return true;
  }
}
