import { PLAYER_ART, type SpriteArt } from './art';
import { PLAYER } from './player';
import { STARTING_WEAPON, type WeaponId } from './weapons';

/** Identifier of a playable character; also the key in `CHARACTERS`. */
export type CharacterId = 'wizard';

/** Base numbers of a character. Speed px/s, radius px (body), times in ms. */
export interface CharacterStats {
  readonly speed: number;
  readonly maxHp: number;
  readonly radius: number;
  /** Window after a hit during which no further damage lands. */
  readonly invulnerabilityMs: number;
  /** px within which XP gems start flying to the player. */
  readonly gemPickupRadius: number;
}

/**
 * A playable character: everything that differs between characters. Runtime code never imports
 * one character's numbers: the Player is built from a definition and carries it.
 */
export interface CharacterDef {
  readonly id: CharacterId;
  readonly name: string;
  readonly stats: CharacterStats;
  readonly art: SpriteArt;
  /** Weapon the run starts with, at level 1. */
  readonly startingWeapon: WeaponId;
}

/**
 * All playable characters. Adding one: an entry here, its key in `CHARACTER_TEXTURE_KEYS`
 * (shared/textureKeys.ts; Boot draws a texture per entry), and a way to choose it (GameScene uses
 * `DEFAULT_CHARACTER` until there is a character select screen).
 */
export const CHARACTERS: Readonly<Record<CharacterId, CharacterDef>> = {
  wizard: {
    id: 'wizard',
    name: 'Wizard',
    stats: PLAYER,
    art: PLAYER_ART,
    startingWeapon: STARTING_WEAPON,
  },
};

/** The character a run uses until there is a character select screen. */
export const DEFAULT_CHARACTER: CharacterId = 'wizard';
