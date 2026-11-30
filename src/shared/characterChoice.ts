import { DEFAULT_CHARACTER, type CharacterId } from '../data/characters';

let chosen: CharacterId = DEFAULT_CHARACTER;

/**
 * Remembers the class for this page load (set by the menu on Start, or from the URL in test mode).
 * GameScene reads it in `create()`, so a restart after Game Over keeps the class.
 */
export function chooseCharacter(id: CharacterId): void {
  chosen = id;
}

/** The class the next run uses; `DEFAULT_CHARACTER` until one is chosen. */
export function chosenCharacter(): CharacterId {
  return chosen;
}
