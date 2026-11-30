/**
 * The Wizard's base stats (docs/design-numbers.md section 1), used by `CHARACTERS.wizard` in
 * `characters.ts`. Speed px/s, radius px, invulnerabilityMs = window after a hit during which no
 * further damage lands, gemPickupRadius = px within which XP gems start flying to the player.
 */
export const PLAYER = {
  speed: 160,
  maxHp: 100,
  radius: 14,
  invulnerabilityMs: 500,
  gemPickupRadius: 100,
} as const;

/** The Swordman's base stats (docs/design-numbers.md section 14), same fields as `PLAYER`. */
export const SWORDMAN = {
  speed: 150,
  maxHp: 140,
  radius: 14,
  invulnerabilityMs: 500,
  gemPickupRadius: 100,
} as const;

/** Placeholder fill colour of the player; skills and enemies must differ from it. */
export const PLAYER_COLOR = 0xe8d36a;
