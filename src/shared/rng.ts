export interface Rng {
  readonly seed: number;
  /** [0, 1) */
  next(): number;
  /** Integer in [min, max] inclusive. */
  int(min: number, max: number): number;
  /** [min, max) */
  float(min: number, max: number): number;
}

/**
 * Named random streams of one run, all derived from the run seed. Each kind of roll draws from its
 * own stream, so new random rolls (procs, crits, boss choices) don't shift the spawn or upgrade
 * sequences that seeded tests depend on.
 */
export type RngStream =
  | 'spawns'
  | 'upgrades'
  | 'combat'
  | 'procs'
  | 'crits'
  | 'pickups'
  | 'elites'
  | 'fusions'
  | 'events'
  | 'cards';

/**
 * Fixed index per stream, part of seeded determinism. Never reorder or reuse an index: a new
 * stream takes the next number, so adding one can't change the existing streams.
 */
const STREAM_INDEX: Readonly<Record<RngStream, number>> = {
  spawns: 0,
  upgrades: 1,
  combat: 2,
  procs: 3,
  crits: 4,
  /** Kill-drop roll and the dropped kind (pickups, chest). */
  pickups: 5,
  /** The stage elite's ring angle and its recycle angle (keeps `spawns` untouched by the elite). */
  elites: 6,
  /** Type roll of a spawn that fuses at the alive cap (keeps `spawns` untouched by fusions). */
  fusions: 7,
  /** Swarm direction angle and the recycle angle of ring members (keeps `spawns` untouched by wave events). */
  events: 8,
  /** The MVP chest's card draw (keeps every other stream untouched by cards). */
  cards: 9,
};

const STREAM_NAMES = Object.keys(STREAM_INDEX) as RngStream[];

/** mulberry32: small, fast, good enough for gameplay. Same seed = same sequence. */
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

/**
 * Seed of stream number `index` for run seed `seed`. Index 0 is the run seed itself (the spawn
 * stream keeps the generator the game used before streams existed); the others go through the
 * murmur3 finaliser so neighbouring indices and seeds give unrelated sequences.
 */
export function deriveSeed(seed: number, index: number): number {
  if (index === 0) return seed >>> 0;
  let hash = (seed + Math.imul(index, 0x9e3779b9)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0;
}

let streams: Record<RngStream, Rng> = createStreams(1);

/** Starts every stream from run seed `seed`. Called once at boot (restarts don't reseed). */
export function setGameSeed(seed: number): void {
  streams = createStreams(seed);
}

/** The game-wide generator of `stream`. Game code never uses Math.random. */
export function gameRng(stream: RngStream): Rng {
  return streams[stream];
}

function createStreams(seed: number): Record<RngStream, Rng> {
  const created = {} as Record<RngStream, Rng>;
  for (const name of STREAM_NAMES) created[name] = createRng(deriveSeed(seed, STREAM_INDEX[name]));
  return created;
}
