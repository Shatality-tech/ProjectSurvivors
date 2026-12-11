import Phaser from 'phaser';
import {
  MUSIC,
  MUSIC_FADES,
  MUSIC_TRACKS,
  SFX,
  SFX_KEYS,
  DEFAULT_VOLUME_LEVEL,
  VOLUME_LEVELS,
  type MusicTrack,
  type SfxKey,
} from '../data/audio';
import { MusicMixer } from './rules/musicMixer';
import { SfxGate } from './rules/sfxGate';
import {
  clickVolume,
  effectiveVolume,
  isMuted,
  toggleMuteKey,
  type VolumeState,
} from './rules/volumeControl';

/** What `state().audio` reports (the sound button adds its own `button` entry). */
export interface AudioSnapshot {
  /** Keys in Phaser's audio cache (SFX at boot, music as it arrives). */
  loaded: string[];
  /** Per sound: plays that passed the gate and were handed to Phaser this run. */
  played: Record<SfxKey, number>;
  music: {
    /** Track being faded to, or null for silence. */
    current: MusicTrack | null;
    fading: boolean;
    tracks: Record<MusicTrack, { playing: boolean; volume: number; phaserVolume: number }>;
  };
  /** AudioContext state, or 'none' without Web Audio. */
  contextState: string;
  volumeLevel: number;
  /** Master volume of the current level (kept while muted by M; `muted` is the flag). */
  volume: number;
  muted: boolean;
  /** Frame of the sound button icon (3 = muted). */
  iconFrame: number;
}

/** The parts of a Phaser sound this class uses (the base type in phaser.d.ts omits them). */
type PhaserSound = Phaser.Sound.BaseSound & {
  volume: number;
  currentConfig: { volume: number };
};

/**
 * Game-wide audio: the sound effects (with their spacing gate), the three music tracks with their
 * crossfades, and the master volume. Created once in Boot and kept across scene restarts.
 *
 * It only reads the run clock times it is given and never touches game state or any `gameRng` stream, so
 * seeded runs are identical with and without sound. Fades run on game steps, not on the run clock,
 * so they continue through level-up and Esc pauses and stay deterministic under `__test.step()`.
 * The mixer advances on POST_STEP (not STEP) because that fires after the scene updates: a fade
 * requested during a scene update() (for example a restart during a fade-out) starts advancing on
 * that same frame instead of one frame late, which avoided a volume dip. POST_STEP still fires
 * for both `game.step` and `game.headlessStep`, and while the Game scene is paused.
 */
export class AudioDirector {
  private readonly gate = new SfxGate(SFX_KEYS.map((key) => SFX[key].minGapMs));
  private readonly mixer = new MusicMixer<MusicTrack>(MUSIC_TRACKS);
  /** Preallocated sound instances per SFX key, played round-robin. Empty if the file failed to load. */
  private readonly voices: PhaserSound[][] = [];
  private readonly nextVoice: number[] = SFX_KEYS.map(() => 0);
  /** One looping instance per music track; null until the track has loaded. */
  private readonly musicSounds: (PhaserSound | null)[] = MUSIC_TRACKS.map(() => null);
  /** Last volume handed to each music sound (skips redundant calls). */
  private readonly appliedMusicVolume = new Float64Array(MUSIC_TRACKS.length).fill(-1);
  /** The track the game asked for last; it starts fading once it has loaded. */
  private wanted: MusicTrack | null = null;
  private volumeState: VolumeState = { level: DEFAULT_VOLUME_LEVEL, mutedByKey: false };
  /** Plays per SFX key this run, indexed like SFX_KEYS. */
  private readonly playedCounts = new Uint32Array(SFX_KEYS.length);

  constructor(private readonly game: Phaser.Game) {
    for (const key of SFX_KEYS) {
      const instances: PhaserSound[] = [];
      // A missing file (failed load) leaves no voices, so that sound is silent but nothing throws.
      if (game.cache.audio.exists(key)) {
        for (let i = 0; i < SFX[key].voices; i++) {
          instances.push(game.sound.add(key, { volume: SFX[key].volume }) as PhaserSound);
        }
      }
      this.voices.push(instances);
    }
    this.applyMasterVolume();
    game.events.on(Phaser.Core.Events.POST_STEP, this.onStep);
  }

  /**
   * Queues the music files on `loader` and starts it. Called once from a scene that keeps running,
   * after boot, so neither the first screen nor `ready` waits for the music. Each track gets its
   * sound instance as it arrives.
   */
  loadMusic(loader: Phaser.Loader.LoaderPlugin): void {
    let queued = false;
    for (const track of MUSIC_TRACKS) {
      if (this.game.cache.audio.exists(MUSIC[track].key)) {
        this.onMusicLoaded(track);
        continue;
      }
      loader.audio(MUSIC[track].key, MUSIC[track].path);
      queued = true;
      loader.once(`${Phaser.Loader.Events.FILE_KEY_COMPLETE}audio-${MUSIC[track].key}`, () => {
        this.onMusicLoaded(track);
      });
    }
    if (queued) loader.start();
  }

  /**
   * Plays sound `key` unless its gate blocks it. `nowMs` is run-clock time (0 outside a run).
   * Counted in `played` when handed to Phaser.
   */
  playSfx(key: SfxKey, nowMs: number): void {
    const index = SFX_INDEX[key];
    const instances = this.voices[index]!;
    if (instances.length === 0 || !this.gate.tryPlay(index, nowMs)) return;
    const voice = this.nextVoice[index]!;
    instances[voice]!.play();
    this.nextVoice[index] = (voice + 1) % instances.length;
    this.playedCounts[index] = this.playedCounts[index]! + 1;
  }

  /** New run: forget the gate times and zero the play counts. Music is not touched. */
  resetRun(): void {
    this.gate.reset();
    this.playedCounts.fill(0);
  }

  /**
   * Fades to `track` (fade time by track: menu fades in, battle and boss crossfade). If the track
   * has not loaded yet it is remembered in `wanted` and starts, with its normal fade, when it
   * arrives (onMusicLoaded). Meanwhile whatever is playing now fades out over the requested
   * track's fade time instead of staying current at full volume; the mixer's `current` is null
   * while waiting.
   */
  playMusic(track: MusicTrack): void {
    this.wanted = track;
    if (this.musicSounds[MUSIC_TRACKS.indexOf(track)] === null) {
      this.mixer.stopAll(fadeMsFor(track));
      this.syncMusic();
      return;
    }
    this.mixer.play(track, fadeMsFor(track));
    this.syncMusic();
  }

  /**
   * Fades all music out (run end). Clears `wanted`, so a track that was still waiting to load
   * does not start later.
   */
  stopMusic(): void {
    this.wanted = null;
    this.mixer.stopAll(MUSIC_FADES.outMs);
    this.syncMusic();
  }

  /** Sound button click: next volume level (wraps), or unmute at the current level after M. */
  clickVolume(): void {
    this.volumeState = clickVolume(this.volumeState, VOLUME_LEVELS.length);
    this.applyMasterVolume();
  }

  /** M key: mute, or unmute back to the previous level. */
  toggleMute(): void {
    this.volumeState = toggleMuteKey(this.volumeState, VOLUME_LEVELS.length);
    this.applyMasterVolume();
  }

  /** Frame of the sound button icon: the level's waves, or 3 (speaker with an X) when muted. */
  iconFrame(): number {
    return isMuted(this.volumeState, VOLUME_LEVELS.length)
      ? VOLUME_LEVELS.length - 1
      : this.volumeState.level;
  }

  /** Snapshot for `state().audio`. Allocates: tests only. */
  snapshot(): AudioSnapshot {
    const played = {} as Record<SfxKey, number>;
    for (const key of SFX_KEYS) played[key] = this.playedCounts[SFX_INDEX[key]]!;
    const tracks = {} as AudioSnapshot['music']['tracks'];
    for (let i = 0; i < MUSIC_TRACKS.length; i++) {
      const track = MUSIC_TRACKS[i]!;
      const sound = this.musicSounds[i]!;
      tracks[track] = {
        playing: sound !== null && sound.isPlaying,
        volume: this.mixer.gain(track) * MUSIC[track].volume,
        phaserVolume: sound === null ? 0 : sound.currentConfig.volume,
      };
    }
    const manager = this.game.sound as Phaser.Sound.BaseSoundManager & {
      context?: AudioContext;
    };
    return {
      // Sorted: decode order varies between page loads, and states of seeded runs must compare equal.
      loaded: this.game.cache.audio.getKeys().sort(),
      played,
      music: { current: this.mixer.current, fading: this.mixer.fading, tracks },
      contextState: manager.context?.state ?? 'none',
      volumeLevel: this.volumeState.level,
      volume: VOLUME_LEVELS[this.volumeState.level]!,
      muted: isMuted(this.volumeState, VOLUME_LEVELS.length),
      iconFrame: this.iconFrame(),
    };
  }

  /** Every game step, after the scenes update (POST_STEP): advances the fades. */
  private readonly onStep = (_time: number, delta: number): void => {
    this.mixer.advance(delta);
    this.syncMusic();
  };

  private onMusicLoaded(track: MusicTrack): void {
    const index = MUSIC_TRACKS.indexOf(track);
    this.musicSounds[index] = this.game.sound.add(MUSIC[track].key, {
      loop: MUSIC[track].loop,
      volume: 0,
    }) as PhaserSound;
    // Only now does a track that was requested early start (and begin its fade).
    if (this.wanted === track) this.playMusic(track);
  }

  /**
   * Hands the mixer's decisions to Phaser: start flagged tracks from the beginning at volume 0,
   * stop faded-out ones, and set each playing track's volume to gain x track volume.
   */
  private syncMusic(): void {
    for (let i = 0; i < MUSIC_TRACKS.length; i++) {
      const track = MUSIC_TRACKS[i]!;
      const sound = this.musicSounds[i]!;
      if (sound === null) continue;
      if (this.mixer.takeStarted(track)) {
        sound.volume = 0;
        this.appliedMusicVolume[i] = 0;
        sound.play();
      }
      if (this.mixer.takeStopped(track)) sound.stop();
      if (!sound.isPlaying) continue;
      const volume = this.mixer.gain(track) * MUSIC[track].volume;
      if (volume !== this.appliedMusicVolume[i]) {
        sound.volume = volume;
        this.appliedMusicVolume[i] = volume;
      }
    }
  }

  private applyMasterVolume(): void {
    this.game.sound.volume = effectiveVolumeOfLevel(this.volumeState);
    this.game.sound.mute = isMuted(this.volumeState, VOLUME_LEVELS.length);
  }
}

/** The level's volume, ignoring M (muting goes through `sound.mute`, so the level's volume is kept). */
function effectiveVolumeOfLevel(state: VolumeState): number {
  return effectiveVolume({ level: state.level, mutedByKey: false }, VOLUME_LEVELS);
}

const SFX_INDEX = Object.fromEntries(SFX_KEYS.map((key, index) => [key, index])) as Record<
  SfxKey,
  number
>;

function fadeMsFor(track: MusicTrack): number {
  if (track === 'menu') return MUSIC_FADES.menuInMs;
  if (track === 'boss') return MUSIC_FADES.toBossMs;
  // Every stage track (battle, forest, ...) fades in like the battle track.
  return MUSIC_FADES.toBattleMs;
}

let instance: AudioDirector | null = null;

/** The game's AudioDirector. Error if called before Boot has created it. */
export function getAudio(): AudioDirector {
  if (instance === null) throw new Error('getAudio called before Boot created the AudioDirector');
  return instance;
}

/** The AudioDirector, or null before Boot has created it. For debug readers that may run earlier. */
export function findAudio(): AudioDirector | null {
  return instance;
}

/** Called once by Boot. */
export function setAudio(director: AudioDirector): void {
  instance = director;
}
