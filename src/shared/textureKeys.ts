import type { CharacterId } from '../data/characters';
import { ENEMIES, type EnemyId } from '../data/enemies';
import { WEAPONS, type WeaponId } from '../data/weapons';
import { VOLUME_LEVELS } from '../data/audio';

/**
 * Keys of the textures (and the one bitmap font) BootScene creates. Every texture is drawn at boot,
 * none is loaded from a file under its own name, so these keys are the only link between the code
 * that draws a texture and the code that uses it.
 */
export const TEXTURE_KEYS = {
  orbitBlade: 'orbit-blade',
  pulseRing: 'pulse-ring',
  gem: 'gem',
  ground: 'ground',
  /** Canvas the damage digit glyphs are drawn on (source of the `damageFont` bitmap font). */
  damageDigits: 'damage-digits',
  /** Bitmap font key (in the bitmap font cache, not the texture manager). */
  damageFont: 'damage',
} as const;

/**
 * Texture key per playable character. Every new character needs an entry (the type demands it).
 * The wizard keeps the key `player`, which tests and `state().art` use.
 */
export const CHARACTER_TEXTURE_KEYS: Readonly<Record<CharacterId, string>> = {
  wizard: 'player',
};

/** Texture key per enemy type. Precomputed so spawning never builds a string. */
export const ENEMY_TEXTURE_KEYS: Readonly<Record<EnemyId, string>> = keyPerId(ENEMIES, 'enemy-');

/** Texture key per weapon; only projectile weapons have such a texture. Precomputed, see above. */
export const PROJECTILE_TEXTURE_KEYS: Readonly<Record<WeaponId, string>> = keyPerId(
  WEAPONS,
  'projectile-',
);

/** Sound button icon per volume level index (the last one is the muted icon). */
export const SOUND_ICON_KEYS: readonly string[] = VOLUME_LEVELS.map(
  (_level, index) => `sound-icon-${index}`,
);

/** Builds `{ id: prefix + id }` for every entry of a content table. */
function keyPerId<Id extends string>(
  table: Readonly<Record<Id, unknown>>,
  prefix: string,
): Record<Id, string> {
  const keys = {} as Record<Id, string>;
  for (const id of Object.keys(table) as Id[]) keys[id] = `${prefix}${id}`;
  return keys;
}
