/** Roster slot a wave mix fills; a stage maps each role to a concrete enemy (the boss is scheduled separately). */
export type EnemyRole = 'walker' | 'swarmer' | 'brute';

/** Weights in percent per type; a row's weights sum to 100. */
export type EnemyMix = Readonly<Record<EnemyRole, number>>;

/** One row of the wave table: applies from startMs (stage ms) until the next row starts. */
export interface WaveRow {
  readonly startMs: number;
  readonly spawnsPerSecond: number;
  readonly maxAlive: number;
  readonly mix: EnemyMix;
}

/**
 * The row in effect at elapsedMs (last row with startMs <= elapsedMs; the last row forever after).
 * Returns the row object itself. RangeError if elapsedMs is negative or non-finite, rows is empty
 * or rows[0].startMs is not 0. No allocation.
 */
export function waveAt(rows: readonly WaveRow[], elapsedMs: number): WaveRow {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) {
    throw new RangeError(`Invalid elapsed time: ${elapsedMs}`);
  }
  const first = rows[0];
  if (first === undefined || first.startMs !== 0) {
    throw new RangeError('Wave table must start at 0 ms');
  }
  let current = first;
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i]!;
    if (row.startMs > elapsedMs) break;
    current = row;
  }
  return current;
}

/**
 * Type for `roll` in [0, total weight): walks walker, swarmer, brute in that fixed order, so
 * walker covers [0, w), swarmer [w, w+s), brute the rest. Zero weights are never returned.
 * RangeError if roll is outside [0, total) or non-finite. No allocation.
 */
export function pickWeighted(mix: EnemyMix, roll: number): EnemyRole {
  const total = mix.walker + mix.swarmer + mix.brute;
  if (!Number.isFinite(roll) || roll < 0 || roll >= total) {
    throw new RangeError(`Roll ${roll} outside [0, ${total})`);
  }
  if (roll < mix.walker) return 'walker';
  if (roll < mix.walker + mix.swarmer) return 'swarmer';
  return 'brute';
}

/** The only type with weight > 0, or null if several have weight > 0 (decides whether a spawn rolls its type). */
export function soleType(mix: EnemyMix): EnemyRole | null {
  const hasWalker = mix.walker > 0;
  const hasSwarmer = mix.swarmer > 0;
  const hasBrute = mix.brute > 0;
  const kinds = Number(hasWalker) + Number(hasSwarmer) + Number(hasBrute);
  if (kinds !== 1) return null;
  if (hasWalker) return 'walker';
  return hasSwarmer ? 'swarmer' : 'brute';
}
