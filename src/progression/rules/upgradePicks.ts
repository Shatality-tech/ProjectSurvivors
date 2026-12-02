/** Normal cards per level-up (the evolution card is an extra 4th). */
export const CHOICES_PER_LEVEL_UP = 3;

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

/**
 * Relative offer chances, positive integers: `owned` for an option at level 1 or more, `fresh`
 * for one at level 0. Integers keep the weighted roll on `IntSource.int`.
 */
export interface OfferWeights {
  readonly owned: number;
  readonly fresh: number;
}

/** Every option equally likely. */
const EQUAL_WEIGHTS: OfferWeights = { owned: 1, fresh: 1 };

/** Structural seeded RNG (util/rng.ts `Rng` satisfies it). */
export interface IntSource {
  /** Integer in [min, max] inclusive. */
  int(min: number, max: number): number;
}

/**
 * Picks `count` choices: distinct options whose current level (`levels[id] ?? 0`) is below their
 * max level, each offered at current + 1. Each slot draws one `rng.int` over the summed weights of
 * the options still left (weighted sampling without replacement; `weights` default: all equal).
 * Missing slots become Heal (`level` 0). The final order is shuffled too, so a real upgrade is not
 * always on the first card. Allocates (called at level-up time only).
 * RangeError unless `count` is a positive integer and both weights are positive integers.
 */
export function pickUpgrades(
  options: readonly UpgradeOption[],
  levels: Readonly<Record<string, number>>,
  rng: IntSource,
  count: number,
  weights: OfferWeights = EQUAL_WEIGHTS,
): UpgradeChoice[] {
  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError(`Invalid choice count: ${count}`);
  }
  assertWeight(weights.owned, 'owned');
  assertWeight(weights.fresh, 'fresh');
  const available = options.filter((option) => (levels[option.id] ?? 0) < option.maxLevel);
  const weightOf = (option: UpgradeOption): number =>
    (levels[option.id] ?? 0) > 0 ? weights.owned : weights.fresh;
  const choices: UpgradeChoice[] = [];
  const picks = Math.min(count, available.length);
  for (let slot = 0; slot < picks; slot++) {
    const swapWith = weightedIndex(available, slot, weightOf, rng);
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

/**
 * Index (from `start` on) of the option a weighted roll lands on: one `rng.int` over the summed
 * weights of `options[start..]`, then a walk until the running sum passes the roll.
 */
function weightedIndex(
  options: readonly UpgradeOption[],
  start: number,
  weightOf: (option: UpgradeOption) => number,
  rng: IntSource,
): number {
  let total = 0;
  for (let index = start; index < options.length; index++) total += weightOf(options[index]!);
  const roll = rng.int(0, total - 1);
  let runningSum = 0;
  for (let index = start; index < options.length; index++) {
    runningSum += weightOf(options[index]!);
    if (roll < runningSum) return index;
  }
  // Unreachable while roll < total; keeps the return type a number.
  return options.length - 1;
}

/** RangeError unless `weight` is a positive integer. */
function assertWeight(weight: number, name: string): void {
  if (!Number.isInteger(weight) || weight < 1) {
    throw new RangeError(`Invalid ${name} offer weight: ${weight}`);
  }
}

/**
 * A reroll: exactly one normal draw of 3 cards (`pickUpgrades` with count 3), so it uses the RNG
 * like a level-up roll does. Named so a unit test pins that.
 */
export function rerollChoices(
  options: readonly UpgradeOption[],
  levels: Readonly<Record<string, number>>,
  rng: IntSource,
  weights: OfferWeights,
): UpgradeChoice[] {
  return pickUpgrades(options, levels, rng, CHOICES_PER_LEVEL_UP, weights);
}

/**
 * The card that replaces a banished one: one weighted draw over `options` without the ids in
 * `shown` (the other cards on screen). With count 1 the final shuffle draws nothing, so this makes
 * exactly one `rng.int`, or none and Heal when nothing is left. Allocates: level-up time only.
 */
export function pickReplacement(
  options: readonly UpgradeOption[],
  levels: Readonly<Record<string, number>>,
  shown: readonly string[],
  rng: IntSource,
  weights: OfferWeights,
): UpgradeChoice {
  const candidates = options.filter((option) => !shown.includes(option.id));
  return pickUpgrades(candidates, levels, rng, 1, weights)[0]!;
}
