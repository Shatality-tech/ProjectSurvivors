/**
 * Player constants (docs/design-numbers.md section 1). Speed px/s, radius px,
 * invulnerabilityMs = window after a hit during which no further damage lands.
 */
export const PLAYER = { speed: 160, maxHp: 100, radius: 14, invulnerabilityMs: 500 } as const;

/** Placeholder fill colour of the player; weapons and enemies must differ from it. */
export const PLAYER_COLOR = 0xe8d36a;
