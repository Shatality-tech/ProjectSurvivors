/** Id of the filler choice offered when too few upgrades are available. */
export const HEAL_ID = 'heal';

/** An upgrade that can be offered: its id and the highest level it reaches. */
export interface UpgradeOption {
  readonly id: string;
  readonly maxLevel: number;
}

/** One card: the upgrade id and the level it gives (0 for Heal). */
export interface UpgradeChoice {
  readonly id: string;
  readonly level: number;
}

/** Structural seeded RNG (util/rng.ts `Rng` satisfies it). */
export interface IntSource {
  /** Integer in [min, max] inclusive. */
  int(min: number, max: number): number;
}

/**
 * Picks `count` choices: distinct options whose current level (`levels[id] ?? 0`) is below their
 * max level, chosen by a partial Fisher-Yates with `rng.int`, each offered at current + 1. Missing
 * slots become Heal (`level` 0). The final order is shuffled too, so a real upgrade is not always
 * on the first card. Allocates (called at level-up time only).
 * RangeError unless `count` is a positive integer.
 */
export function pickUpgrades(
  options: readonly UpgradeOption[],
  levels: Readonly<Record<string, number>>,
  rng: IntSource,
  count: number,
): UpgradeChoice[] {
  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError(`Invalid choice count: ${count}`);
  }
  const available = options.filter((option) => (levels[option.id] ?? 0) < option.maxLevel);
  const choices: UpgradeChoice[] = [];
  const picks = Math.min(count, available.length);
  for (let slot = 0; slot < picks; slot++) {
    const swapWith = rng.int(slot, available.length - 1);
    const picked = available[swapWith]!;
    available[swapWith] = available[slot]!;
    available[slot] = picked;
    choices.push({ id: picked.id, level: (levels[picked.id] ?? 0) + 1 });
  }
  while (choices.length < count) choices.push({ id: HEAL_ID, level: 0 });
  for (let slot = choices.length - 1; slot > 0; slot--) {
    const swapWith = rng.int(0, slot);
    const held = choices[slot]!;
    choices[slot] = choices[swapWith]!;
    choices[swapWith] = held;
  }
  return choices;
}
