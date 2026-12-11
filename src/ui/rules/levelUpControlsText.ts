/** Heading of the level-up overlay while banish is armed. */
export const BANISH_HEADING = 'Banish which card?';

/** Heading of the level-up overlay during a treasure-chest pick. */
export const CHEST_HEADING = 'Treasure chest';

/** Heading of the level-up overlay during an MVP chest pick. */
export const MVP_HEADING = 'MVP chest';

/** Button text with key hint and live count, e.g. "[R] Reroll (3)". */
export function controlLabel(kind: 'reroll' | 'banish', left: number): string {
  return kind === 'reroll' ? `[R] Reroll (${left})` : `[B] Banish (${left})`;
}
