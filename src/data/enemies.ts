import type { TargetSize } from '../skills/rules/skillTypes';

/** Identifier of an enemy type; also the key in `ENEMIES`. */
export type EnemyId = 'walker' | 'swarmer' | 'brute' | 'boss';

/** Base stats of one enemy type (docs/design-numbers.md section 2). Speeds in px/s, radius in px. */
export interface EnemyDef {
  readonly id: EnemyId;
  readonly hp: number;
  readonly speed: number;
  readonly contactDamage: number;
  readonly xp: number;
  readonly radius: number;
  /** Size class for skills that hit by size (Clashing Spiral). */
  readonly size: TargetSize;
  /** Placeholder circle fill colour (distinct from the yellow player). */
  readonly color: number;
}

/** All enemy types. Which ones spawn when is set by the wave table (`waves.ts`). */
export const ENEMIES: Readonly<Record<EnemyId, EnemyDef>> = {
  walker: {
    id: 'walker',
    hp: 10,
    speed: 70,
    contactDamage: 8,
    xp: 1,
    radius: 14,
    size: 'small',
    color: 0xc0504d,
  },
  swarmer: {
    id: 'swarmer',
    hp: 6,
    speed: 115,
    contactDamage: 5,
    xp: 1,
    radius: 10,
    size: 'small',
    color: 0x9b59b6,
  },
  brute: {
    id: 'brute',
    hp: 50,
    speed: 50,
    contactDamage: 15,
    xp: 4,
    radius: 22,
    size: 'medium',
    color: 0x4f7f4f,
  },
  boss: {
    id: 'boss',
    hp: 800,
    speed: 75,
    contactDamage: 30,
    xp: 0,
    radius: 40,
    size: 'large',
    color: 0x8b1a1a,
  },
};

/** True if `value` is one of the enemy ids (own keys only, so 'toString' is rejected). */
export function isEnemyId(value: string): value is EnemyId {
  return Object.prototype.hasOwnProperty.call(ENEMIES, value);
}
