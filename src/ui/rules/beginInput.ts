/** Key codes (`KeyboardEvent.keyCode`) that never start the game from the "Click to begin" screen. */
const NON_BEGIN_KEY_CODES: ReadonlySet<number> = new Set([
  77, // M
  27, // Escape
  16, // Shift
  17, // Control
  18, // Alt
  91, // Meta (left)
  92, // Meta (right)
  93, // Meta (context menu)
]);

/**
 * Whether a key press should start the game from the "Click to begin" screen.
 *
 * M is the mute key and the SoundButton scene matches it by keyCode, so this filter uses keyCode
 * too: on non-Latin layouts `event.key` for the M position is a different character, and the two
 * checks would disagree. Escape and bare modifier keys do not count as a user gesture for
 * unlocking audio in browsers, so beginning on them would leave the music locked.
 */
export function startsBegin(keyCode: number): boolean {
  return !NON_BEGIN_KEY_CODES.has(keyCode);
}
