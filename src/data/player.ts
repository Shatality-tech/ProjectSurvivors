/**
 * The Wizard's base stats (docs/design-numbers.md section 1), used by `CHARACTERS.wizard` in
 * `characters.ts`. Speed px/s, radius px, invulnerabilityMs = window after a hit during which no
 * further damage lands, gemPickupRadius = px within which XP gems start flying to the player, contactDamageTaken =
 * multiplier on every contact hit (1 = no cut).
 */
export const PLAYER = {
  speed: 160,
  maxHp: 100,
  radius: 14,
  invulnerabilityMs: 500,
  gemPickupRadius: 100,
  contactDamageTaken: 1,
} as const;

/** The Knight's base stats (docs/design-numbers.md section 14), same fields as `PLAYER`. */
export const KNIGHT = {
  speed: 150,
  maxHp: 140,
  radius: 14,
  invulnerabilityMs: 500,
  gemPickupRadius: 100,
  contactDamageTaken: 0.75,
} as const;

/** Placeholder fill colour of the player; skills and enemies must differ from it. */
export const PLAYER_COLOR = 0xe8d36a;
