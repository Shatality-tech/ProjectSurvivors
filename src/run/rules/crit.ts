/**
 * How a hit treats crits: `roll` draws against the crit chance, `sure` always crits (Counter
 * Attack's answer) and `never` cannot crit (ticks, Death Bound's reflect).
 */
export type CritMode = 'roll' | 'sure' | 'never';

/**
 * True when a roll in [0, 1) crits at `chance` (a fraction; may exceed 1). Strict: a roll equal
 * to the chance does not crit, so chance 0 never crits.
 */
export function rollsCrit(chance: number, roll: number): boolean {
  return roll < chance;
}

/** The damage of a crit: `amount` times `multiplier`. */
export function critAmount(amount: number, multiplier: number): number {
  return amount * multiplier;
}
