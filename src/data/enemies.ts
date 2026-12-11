import type { ChargeTuning } from '../enemies/rules/chargeBehaviour';
import type { EnemyRole } from '../enemies/rules/waveSchedule';
import type { TargetSize } from '../skills/rules/skillTypes';

/** Identifier of an enemy type; also the key in `ENEMIES`. */
export type EnemyId =
  | 'walker'
  | 'swarmer'
  | 'brute'
  | 'boss'
  | 'tarou'
  | 'thiefBug'
  | 'thiefBugMale'
  | 'goldenThiefBug'
  | 'spore'
  | 'wolf'
  | 'bigfoot';

/** How an enemy moves: `chase` walks at the player; `charge` adds the wind-up and dash cycle on top. */
export type EnemyBehaviour = 'chase' | 'charge';

/** Base stats of one enemy type (docs/design-numbers.md section 2). Speeds in px/s, radius in px. */
export interface EnemyDef {
  readonly id: EnemyId;
  /** Which roster slot of a stage this enemy fills ('boss' for the stage boss). State counts enemies by role. */
  readonly role: EnemyRole | 'boss';
  readonly hp: number;
  readonly speed: number;
  readonly contactDamage: number;
  readonly xp: number;
  readonly radius: number;
  /** Size class for skills that hit by size (Clashing Spiral). */
  readonly size: TargetSize;
  /** Placeholder circle fill colour (distinct from the yellow player). */
  readonly color: number;
  /** Movement behaviour; every def states it. The boss never uses a behaviour. */
  readonly behaviour: EnemyBehaviour;
  /** Charge cycle numbers: present exactly when `behaviour` is `'charge'`, null otherwise. */
  readonly charge: ChargeTuning | null;
}

/**
 * Thief Bug Male's charge cycle (docs/design-numbers.md section 2): times in ms, distances in px,
 * dash speed in px/s (360 px/s for 500 ms is a 180 px dash).
 */
export const THIEF_BUG_MALE_CHARGE: ChargeTuning = {
  rangePx: 200,
  minRangePx: 60,
  windupMs: 600,
  dashSpeed: 360,
  dashMs: 500,
  cooldownMs: 4000,
  firstDelayMs: 1500,
};

/** The Wolf's leap: a shorter crouch and a quicker, shorter pounce (135 px) than the Thief Bug Male. */
export const WOLF_LEAP: ChargeTuning = {
  rangePx: 160,
  minRangePx: 40,
  windupMs: 400,
  dashSpeed: 450,
  dashMs: 300,
  cooldownMs: 3000,
  firstDelayMs: 1000,
};

/**
 * Fusion of spawns due at the alive cap (docs/design-numbers.md section 4): an enemy takes at most
 * `maxFuses` merges, each adding `scalePerFuse` to its sprite and hit-radius scale and `hpPerFuse` times the base HP.
 */
export const FUSION_TUNING = { maxFuses: 4, scalePerFuse: 0.08, hpPerFuse: 0.5 } as const;

/** All enemy types. Which ones spawn when is set by the wave table (`waves.ts`). */
export const ENEMIES: Readonly<Record<EnemyId, EnemyDef>> = {
  walker: {
    id: 'walker',
    role: 'walker',
    hp: 10,
    speed: 70,
    contactDamage: 8,
    xp: 1,
    radius: 14,
    size: 'small',
    color: 0xc0504d,
    behaviour: 'chase',
    charge: null,
  },
  swarmer: {
    id: 'swarmer',
    role: 'swarmer',
    hp: 6,
    speed: 115,
    contactDamage: 5,
    xp: 1,
    radius: 10,
    size: 'small',
    color: 0x9b59b6,
    behaviour: 'chase',
    charge: null,
  },
  brute: {
    id: 'brute',
    role: 'brute',
    hp: 50,
    speed: 50,
    contactDamage: 15,
    xp: 4,
    radius: 22,
    size: 'medium',
    color: 0x4f7f4f,
    behaviour: 'chase',
    charge: null,
  },
  boss: {
    id: 'boss',
    role: 'boss',
    hp: 800,
    speed: 75,
    contactDamage: 30,
    xp: 0,
    radius: 40,
    size: 'large',
    color: 0x8b1a1a,
    behaviour: 'chase',
    charge: null,
  },
  // Prontera Culvert roster (slice 15): the walker, swarmer and brute numbers copied exactly (colours differ: the
  // placeholder fills must be distinct), so
  // seeded balance does not move until the XP and wave rework (slice 15b).
  tarou: {
    id: 'tarou',
    role: 'walker',
    hp: 10,
    speed: 70,
    contactDamage: 8,
    xp: 1,
    radius: 14,
    size: 'small',
    color: 0xb8734a,
    behaviour: 'chase',
    charge: null,
  },
  thiefBug: {
    id: 'thiefBug',
    role: 'swarmer',
    hp: 6,
    speed: 115,
    contactDamage: 5,
    xp: 1,
    radius: 10,
    size: 'small',
    color: 0x7d5a3c,
    behaviour: 'chase',
    charge: null,
  },
  thiefBugMale: {
    id: 'thiefBugMale',
    role: 'brute',
    hp: 50,
    speed: 50,
    contactDamage: 15,
    xp: 4,
    radius: 22,
    size: 'medium',
    color: 0x5a4630,
    behaviour: 'charge',
    charge: THIEF_BUG_MALE_CHARGE,
  },
  // Stage 1 boss (slice 16): today's boss numbers; its skills live in `data/bosses.ts`.
  goldenThiefBug: {
    id: 'goldenThiefBug',
    role: 'boss',
    hp: 800,
    speed: 75,
    contactDamage: 30,
    xp: 0,
    radius: 40,
    size: 'large',
    color: 0xe0b030,
    behaviour: 'chase',
    charge: null,
  },
  // Payon Forest roster (slice 17): about 2.2x the culvert's HP.
  spore: {
    id: 'spore',
    role: 'walker',
    hp: 24,
    speed: 65,
    contactDamage: 10,
    xp: 1,
    radius: 14,
    size: 'medium',
    color: 0xc8783c,
    behaviour: 'chase',
    charge: null,
  },
  wolf: {
    id: 'wolf',
    role: 'swarmer',
    hp: 14,
    speed: 120,
    contactDamage: 7,
    xp: 1,
    radius: 11,
    size: 'medium',
    color: 0x8a8f99,
    behaviour: 'charge',
    charge: WOLF_LEAP,
  },
  bigfoot: {
    id: 'bigfoot',
    role: 'brute',
    hp: 110,
    speed: 55,
    contactDamage: 18,
    xp: 4,
    radius: 24,
    size: 'large',
    color: 0x6b4a2e,
    behaviour: 'chase',
    charge: null,
  },
};

/** True if `value` is one of the enemy ids (own keys only, so 'toString' is rejected). */
export function isEnemyId(value: string): value is EnemyId {
  return Object.prototype.hasOwnProperty.call(ENEMIES, value);
}
