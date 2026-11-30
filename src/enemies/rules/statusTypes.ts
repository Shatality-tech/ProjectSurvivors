/** The enemy status effects, in the order `state()` lists them. */
export const STATUS_IDS = [
  'knockback',
  'slow',
  'root',
  'freeze',
  'stun',
  'poison',
  'burn',
  'blind',
  'vulnerable',
  'weakened',
  'sleep',
] as const;

/** One enemy status effect. */
export type StatusId = (typeof STATUS_IDS)[number];

/** True if `value` is one of the status ids. */
export function isStatusId(value: unknown): value is StatusId {
  return typeof value === 'string' && (STATUS_IDS as readonly string[]).includes(value);
}

/** How a boss reacts to a status: immune, or the duration and strength it keeps. */
export interface BossResistance {
  immune: boolean;
  /** Multiplier on the duration (0.5 = half as long). */
  durationScale: number;
  /** Multiplier on the strength (knockback: its distance). */
  strengthScale: number;
}

/** The numbers of one status (content, filled from `data/statuses.ts`). */
export interface StatusDef {
  /** How much this status adds to a boss's break bar (phase 16). */
  breakPower: number;
  boss: BossResistance;
  usesDuration: boolean;
  usesStrength: boolean;
  /** Largest allowed strength; 0 when strength is unused. */
  maxStrength: number;
  defaultDurationMs: number;
  defaultStrength: number;
}

/**
 * All status numbers. `strength` means: a fraction for slow / vulnerable / weakened, damage per tick
 * for poison / burn, distance in px for knockback; unused for the rest.
 */
export interface StatusTuning {
  defs: Readonly<Record<StatusId, StatusDef>>;
  /** How long a knockback push lasts, in ms. */
  knockbackPushMs: number;
  /** Time between poison / burn ticks, in ms. */
  tickIntervalMs: number;
  /** The skill hit that uses up the last of these ends a freeze. */
  freezeHits: number;
  /** Blind enemies wander at this fraction of their speed. */
  blindSpeedFactor: number;
}

/** What a caller applies: a scratch object the caller owns and refills for each call. */
export interface StatusApplication {
  /** Run-clock ms the status lasts (ignored by knockback). */
  durationMs: number;
  /** See `StatusTuning`; ignored by statuses that don't use it. */
  strength: number;
  /** Knockback source point, px. */
  sourceX: number;
  sourceY: number;
}

/** The enemy a status lands on, plus the player position (scratch object owned by the caller). */
export interface StatusTarget {
  x: number;
  y: number;
  playerX: number;
  playerY: number;
  isBoss: boolean;
  /** The enemy's current life id; its parity picks the blind wander side. */
  lifeId: number;
}

/** Result of applying a status. */
export type StatusOutcome = 'applied' | 'immune';
