let startLevel = 1;

/**
 * Remembers the dev start level for this page load (set in main.ts from the URL). Kept apart from
 * `LaunchOptions`, whose shape stays fixed.
 */
export function setStartLevel(level: number): void {
  startLevel = level;
}

/** The level every run of this page load starts at; 1 unless the URL asked for more. */
export function getStartLevel(): number {
  return startLevel;
}
