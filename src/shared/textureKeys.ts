import type { GroundId } from '../data/art';
import type { CharacterId } from '../data/characters';
import { ENEMIES, type EnemyId } from '../data/enemies';
import { SKILLS, type SkillId } from '../data/skills';
import { VOLUME_LEVELS } from '../data/audio';
import { STATUS_LOOKS } from '../data/statusLooks';

/**
 * Keys of the textures (and the one bitmap font) BootScene creates. Every texture is drawn at boot,
 * none is loaded from a file under its own name, so these keys are the only link between the code
 * that draws a texture and the code that uses it.
 */
export const TEXTURE_KEYS = {
  orbitBlade: 'orbit-blade',
  strikeFlash: 'strike-flash',
  /** Bash's sword tile (swung at the player) and slash streaks tile (at the target). */
  strikeSword: 'strike-sword',
  strikeSlash: 'strike-slash',
  /** Spear thrust streak (tapered bar, base at the left) and blade wave crescent (convex edge to the right); both white, tinted per skill. */
  lineThrust: 'line-thrust',
  lineWave: 'line-wave',
  /** Bowling Bash's launch dust trail and motion streak: a flat white band with rounded ends, same size as `lineThrust`. */
  launchBand: 'launch-band',
  /** Counter Attack's ring on the player: white, radius and stroke from `COUNTER_LOOK`, tinted at runtime. */
  counterRing: 'counter-ring',
  /** Soft disc under the player while a timed bonus lasts (tinted per bonus). */
  bonusGlow: 'bonus-glow',
  /** Ring under the player when a magic skill fires (tinted per element). */
  castCircle: 'cast-circle',
  /** Spear Dynamo's ring, Dragon Training's mount oval and Tension Relax's glow (white, tinted at runtime). */
  passiveRing: 'passive-ring',
  passiveMount: 'passive-mount',
  passiveGlow: 'passive-glow',
  gem: 'gem',
  /** Temporary generated looks of the floor pickups and the treasure chest (real item art: phase 40). */
  pickupRedPotion: 'pickup-red-potion',
  pickupYggdrasilBerry: 'pickup-yggdrasil-berry',
  pickupAwakeningPotion: 'pickup-awakening-potion',
  pickupBattleManual: 'pickup-battle-manual',
  pickupGemVacuum: 'pickup-gem-vacuum',
  chest: 'chest',
  /** Canvas the damage digit glyphs are drawn on (source of the `damageFont` bitmap font). */
  damageDigits: 'damage-digits',
  /** Bitmap font key (in the bitmap font cache, not the texture manager). */
  damageFont: 'damage',
  /** The crit damage number's own, larger digit font (canvas and bitmap font key). */
  damageDigitsCrit: 'damage-digits-crit',
  damageFontCrit: 'damage-crit',
  /** Starburst drawn behind a crit damage number (temporary look). */
  damageCritBurst: 'damage-crit-burst',
} as const;

/**
 * Texture key per playable character. Every new character needs an entry (the type demands it).
 * The wizard keeps the key `player`, which tests and `state().art` use.
 */
export const CHARACTER_TEXTURE_KEYS: Readonly<Record<CharacterId, string>> = {
  wizard: 'player',
  knight: 'player-knight',
};

/** Ground texture key per ground (one TileSprite texture each, drawn at boot). */
export const GROUND_TEXTURE_KEYS: Readonly<Record<GroundId, string>> = {
  culvert: 'ground-culvert',
  forest: 'ground-forest',
};

/** Texture key per enemy type. Precomputed so spawning never builds a string. */
export const ENEMY_TEXTURE_KEYS: Readonly<Record<EnemyId, string>> = keyPerId(ENEMIES, 'enemy-');

/** Texture key per skill; only projectile skills have such a texture. Precomputed, see above. */
export const PROJECTILE_TEXTURE_KEYS: Readonly<Record<SkillId, string>> = keyPerId(
  SKILLS,
  'projectile-',
);

/** Ring texture per skill; only nova skills have such a texture. Precomputed, see above. */
export const NOVA_TEXTURE_KEYS: Readonly<Record<SkillId, string>> = keyPerId(SKILLS, 'nova-');

/** Aura texture per skill; only buff skills have such a texture. Precomputed, see above. */
export const BUFF_AURA_TEXTURE_KEYS: Readonly<Record<SkillId, string>> = keyPerId(SKILLS, 'aura-');

/** Icon texture per skill; only buff skills have such a texture. Precomputed, see above. */
export const BUFF_ICON_TEXTURE_KEYS: Readonly<Record<SkillId, string>> = keyPerId(
  SKILLS,
  'buff-icon-',
);

/** Sound button icon per volume level index (the last one is the muted icon). */
export const SOUND_ICON_KEYS: readonly string[] = VOLUME_LEVELS.map(
  (_level, index) => `sound-icon-${index}`,
);

/** Ice block texture per enemy type (a square of the enemy's draw size). */
export const ICE_BLOCK_TEXTURE_KEYS: Readonly<Record<EnemyId, string>> = keyPerId(
  ENEMIES,
  'status-ice-',
);

/** Snare ring texture per enemy type (an ellipse scaled to the enemy's draw size). */
export const SNARE_TEXTURE_KEYS: Readonly<Record<EnemyId, string>> = keyPerId(
  ENEMIES,
  'status-snare-',
);

/** The frames of the stun star cycle, in order. */
export const STUN_STAR_TEXTURE_KEYS: readonly string[] = Array.from(
  { length: STATUS_LOOKS.starFrameCount },
  (_unused, frame) => `status-stun-${frame}`,
);

/** The "Zzz" over a sleeping enemy and the Provoke mark over a vulnerable one. */
export const STATUS_ICON_KEYS = {
  sleep: 'status-sleep',
  provoke: 'status-provoke',
} as const;

/** The icons of the player's slow, burn and curse (stun reuses the first stun star frame). */
export const PLAYER_STATUS_TEXTURE_KEYS = {
  slow: 'player-status-slow',
  burn: 'player-status-burn',
  curse: 'player-status-curse',
} as const;

/** One flame pillar of the Fire Wall look. */
export const FIRE_WALL_PILLAR_TEXTURE_KEY = 'fire-wall-pillar';

/** Builds `{ id: prefix + id }` for every entry of a content table. */
function keyPerId<Id extends string>(
  table: Readonly<Record<Id, unknown>>,
  prefix: string,
): Record<Id, string> {
  const keys = {} as Record<Id, string>;
  for (const id of Object.keys(table) as Id[]) keys[id] = `${prefix}${id}`;
  return keys;
}
