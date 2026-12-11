/** Audio content: sound effects, music tracks, fades, volume steps and the sound button. Numbers: docs/design-numbers.md section 11. */

/** Every sound effect key. Per-key arrays (voices, gates, play counts) follow this order. */
export const SFX_KEYS = [
  'shoot',
  'hit',
  'kill',
  'pickup',
  'pulse',
  'hurt',
  'levelUp',
  'select',
  'bossSpawn',
  'win',
  'lose',
] as const;

/** Key of one sound effect (also its Phaser audio cache key). */
export type SfxKey = (typeof SFX_KEYS)[number];

/** One sound effect's file and playback rules. */
export interface SfxDef {
  /** File under public/, relative so it works with `base: './'`. */
  path: string;
  /** Per-sound volume in (0, 1], multiplied by the master volume. */
  volume: number;
  /** Minimum run-clock ms between two plays of this sound; blocked plays are skipped. */
  minGapMs: number;
  /** Preallocated Phaser sound instances, used round-robin so overlapping plays do not cut each other. */
  voices: number;
}

const sfxPath = (key: SfxKey): string => `assets/audio/sfx/${key}.wav`;

/** Sound effect table. Volumes are set by ear. */
export const SFX: Readonly<Record<SfxKey, SfxDef>> = {
  shoot: { path: sfxPath('shoot'), volume: 0.35, minGapMs: 60, voices: 3 },
  hit: { path: sfxPath('hit'), volume: 0.4, minGapMs: 50, voices: 4 },
  kill: { path: sfxPath('kill'), volume: 0.5, minGapMs: 50, voices: 4 },
  pickup: { path: sfxPath('pickup'), volume: 0.3, minGapMs: 40, voices: 3 },
  pulse: { path: sfxPath('pulse'), volume: 0.6, minGapMs: 0, voices: 2 },
  hurt: { path: sfxPath('hurt'), volume: 0.5, minGapMs: 0, voices: 2 },
  levelUp: { path: sfxPath('levelUp'), volume: 0.5, minGapMs: 0, voices: 1 },
  select: { path: sfxPath('select'), volume: 0.4, minGapMs: 0, voices: 2 },
  bossSpawn: { path: sfxPath('bossSpawn'), volume: 0.6, minGapMs: 0, voices: 1 },
  win: { path: sfxPath('win'), volume: 0.5, minGapMs: 0, voices: 1 },
  lose: { path: sfxPath('lose'), volume: 0.5, minGapMs: 0, voices: 1 },
};

/** The music tracks. */
export const MUSIC_TRACKS = ['menu', 'battle', 'boss', 'forest'] as const;

/** Name of a music track (also its Phaser audio cache key). */
export type MusicTrack = (typeof MUSIC_TRACKS)[number];

/** One music track's file and mix. */
export interface MusicDef {
  /** Phaser audio cache key. */
  key: MusicTrack;
  /** File under public/, relative so it works with `base: './'`. */
  path: string;
  /** Volume at full gain. */
  volume: number;
  loop: boolean;
}

/** Music table: town on the menu, battle during the run, battle 2 once the boss appears, the shrine track in Payon Forest. */
export const MUSIC: Readonly<Record<MusicTrack, MusicDef>> = {
  menu: { key: 'menu', path: 'assets/audio/music/rpgchip03_town.ogg', volume: 0.35, loop: true },
  battle: {
    key: 'battle',
    path: 'assets/audio/music/rpgchip13_battle_1.ogg',
    volume: 0.35,
    loop: true,
  },
  boss: {
    key: 'boss',
    path: 'assets/audio/music/rpgchip14_battle_2.ogg',
    volume: 0.35,
    loop: true,
  },
  forest: {
    key: 'forest',
    path: 'assets/audio/music/rpgchip07_the_shrine_of_mysteries.ogg',
    volume: 0.35,
    loop: true,
  },
};

/** Music fade durations in ms. */
export const MUSIC_FADES = {
  /** Silence to town when the menu opens. */
  menuInMs: 1500,
  /** Crossfade to a stage track (battle, forest) when the run or a stage starts. */
  toBattleMs: 2500,
  /** Crossfade from battle to boss when the boss spawns. */
  toBossMs: 4000,
  /** Fade to silence when the run ends. */
  outMs: 1500,
} as const;

/** Master volume steps of the sound button; the last (0) is muted. */
export const VOLUME_LEVELS = [1, 0.6, 0.3, 0] as const;

/** Index into VOLUME_LEVELS the game starts at on each page load: 60 % (medium). */
export const DEFAULT_VOLUME_LEVEL = 1;

/** The sound button: centre in screen px (960 x 540, bottom-right), icon and click area sizes. */
export const SOUND_BUTTON = { x: 932, y: 512, iconSize: 32, hitSize: 40 } as const;
