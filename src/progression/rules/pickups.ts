/**
 * Pure rules of the floor pickups: the kill-drop roll, the weighted kind draw, the heal amount and
 * the two buff timers. No Phaser, no `data/` import: tuning numbers come in as arguments.
 */

/** The pickup kinds (`PickupKind` in `data/pickups.ts` is this type). */
export type PickupKindName =
  'redPotion' | 'yggdrasilBerry' | 'awakeningPotion' | 'battleManual' | 'gemVacuum';

/** The two kinds that run on a timer. */
export type TimedPickupKind = 'awakeningPotion' | 'battleManual';

/** One entry of the drop table. */
export interface PickupWeight {
  readonly kind: PickupKindName;
  readonly weight: number;
}

/** True when `roll` (in [0, 1)) is under `chance`: a regular kill drops a pickup. */
export function rollKillDrop(roll: number, chance: number): boolean {
  return roll < chance;
}

/**
 * The kind `roll` (in [0, 1)) lands on in the weighted table, walking the entries in order. The
 * weights are normalised by their total, so they need not sum to 100. The last entry also takes
 * any rounding leftover. RangeError for an empty table.
 */
export function pickKind(weights: readonly PickupWeight[], roll: number): PickupKindName {
  if (weights.length === 0) throw new RangeError('Empty pickup table');
  let total = 0;
  for (let i = 0; i < weights.length; i++) total += weights[i]!.weight;
  const target = roll * total;
  let cumulative = 0;
  for (let i = 0; i < weights.length; i++) {
    cumulative += weights[i]!.weight;
    if (target < cumulative) return weights[i]!.kind;
  }
  return weights[weights.length - 1]!.kind;
}

/**
 * HP a pickup restores: a Red Potion `potionHeal` capped at the missing HP, a Yggdrasil Berry all
 * the missing HP, every other kind 0.
 */
export function healAmount(
  kind: PickupKindName,
  hp: number,
  maxHp: number,
  potionHeal: number,
): number {
  const missing = Math.max(0, maxHp - hp);
  if (kind === 'redPotion') return Math.min(potionHeal, missing);
  if (kind === 'yggdrasilBerry') return missing;
  return 0;
}

/**
 * End times of the Awakening Potion and Battle Manual, in run-clock ms. Collecting one again while
 * it runs resets it to the full length (no stacking). The run clock stops while paused, so the
 * timers stop with it.
 */
export class PickupTimers {
  private awakeningEndMs = 0;
  private battleManualEndMs = 0;

  /** Starts (or restarts) the timer of `kind` at `nowMs` for `durationMs`. */
  start(kind: TimedPickupKind, nowMs: number, durationMs: number): void {
    if (kind === 'awakeningPotion') this.awakeningEndMs = nowMs + durationMs;
    else this.battleManualEndMs = nowMs + durationMs;
  }

  /** Ms left on the timer of `kind` at `nowMs`; 0 when it is off. */
  remainingMs(kind: TimedPickupKind, nowMs: number): number {
    const endMs = kind === 'awakeningPotion' ? this.awakeningEndMs : this.battleManualEndMs;
    return Math.max(0, endMs - nowMs);
  }

  /** True while the timer of `kind` runs at `nowMs`. */
  isActive(kind: TimedPickupKind, nowMs: number): boolean {
    return this.remainingMs(kind, nowMs) > 0;
  }

  /** Turns both timers off (the `setStage` jump). */
  reset(): void {
    this.awakeningEndMs = 0;
    this.battleManualEndMs = 0;
  }
}
