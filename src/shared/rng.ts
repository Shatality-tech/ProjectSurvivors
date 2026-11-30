export interface Rng {
  readonly seed: number;
  /** [0, 1) */
  next(): number;
  /** Integer in [min, max] inclusive. */
  int(min: number, max: number): number;
  /** [min, max) */
  float(min: number, max: number): number;
}

export function createRng(seed: number): Rng {
  const normalised = seed >>> 0;
  let a = normalised;
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    seed: normalised,
    next,
    int: (min, max) => {
      if (!Number.isInteger(min) || !Number.isInteger(max) || min > max)
        throw new RangeError(`rng.int invalid bounds: ${min}, ${max}`);
      return min + Math.floor(next() * (max - min + 1));
    },
    float: (min, max) => min + next() * (max - min),
  };
}

let current: Rng = createRng(1);

export function setGameSeed(seed: number): void {
  current = createRng(seed);
}

export function gameRng(): Rng {
  return current;
}
