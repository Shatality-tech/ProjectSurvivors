/** Heading of the level-up overlay while banish is armed. */
export const BANISH_HEADING = 'Banish which card?';

/** Button text with key hint and live count, e.g. "[R] Reroll (3)". */
export function controlLabel(kind: 'reroll' | 'banish', left: number): string {
  return kind === 'reroll' ? `[R] Reroll (${left})` : `[B] Banish (${left})`;
}
