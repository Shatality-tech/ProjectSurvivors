/**
 * Key of every scene, as registered in the game config in `main.ts` (list order = draw order).
 * Use these instead of string literals: a typo then fails to compile instead of failing at runtime.
 */
export const SCENE_KEYS = {
  boot: 'Boot',
  begin: 'Begin',
  menu: 'Menu',
  game: 'Game',
  levelUp: 'LevelUp',
  pause: 'Pause',
  gameOver: 'GameOver',
  debugOverlay: 'DebugOverlay',
  soundButton: 'SoundButton',
} as const;

/** One of the scene keys above. */
export type SceneKey = (typeof SCENE_KEYS)[keyof typeof SCENE_KEYS];
