import { describe, expect, it } from 'vitest';
import {
  MUSIC,
  MUSIC_FADES,
  MUSIC_TRACKS,
  SFX,
  SFX_KEYS,
  SOUND_BUTTON,
  DEFAULT_VOLUME_LEVEL,
  VOLUME_LEVELS,
} from '../../../src/data/audio';

// Slice 12 AC-1 (data part) and AC-6 (volume levels).
const EXPECTED_GAPS: Record<string, number> = {
  shoot: 60,
  hit: 50,
  kill: 50,
  pickup: 40,
  pulse: 0,
  hurt: 0,
  levelUp: 0,
  select: 0,
  bossSpawn: 0,
  win: 0,
  lose: 0,
};

describe('audio data (slice 12)', () => {
  it('AC-1: SFX_KEYS lists exactly the eleven keys of the Sounds table, in order', () => {
    expect([...SFX_KEYS]).toEqual([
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
    ]);
  });

  it('AC-1: every SFX key has an entry and there are no extra entries', () => {
    expect(Object.keys(SFX).sort()).toEqual([...SFX_KEYS].sort());
  });

  it('AC-1: every SFX path is under assets/audio/ (relative, so base ./ works)', () => {
    for (const key of SFX_KEYS) {
      const path = SFX[key].path;
      expect(path.startsWith('assets/audio/')).toBe(true);
      expect(path.startsWith('/')).toBe(false);
    }
  });

  it('AC-1: every SFX volume is in (0, 1]', () => {
    for (const key of SFX_KEYS) {
      expect(SFX[key].volume).toBeGreaterThan(0);
      expect(SFX[key].volume).toBeLessThanOrEqual(1);
    }
  });

  it('AC-1: every SFX minGapMs matches the table and is >= 0', () => {
    for (const key of SFX_KEYS) {
      expect(SFX[key].minGapMs).toBeGreaterThanOrEqual(0);
      expect(SFX[key].minGapMs).toBe(EXPECTED_GAPS[key]);
    }
  });

  it('AC-1: the four music tracks have a path, volume 0.35 and loop true', () => {
    expect([...MUSIC_TRACKS]).toEqual(['menu', 'battle', 'boss', 'forest']);
    for (const track of MUSIC_TRACKS) {
      expect(MUSIC[track].path.startsWith('assets/audio/')).toBe(true);
      expect(MUSIC[track].volume).toBe(0.35);
      expect(MUSIC[track].loop).toBe(true);
    }
  });

  it('AC-1: the forest track is the shrine of mysteries chiptune, looped at 0.35 (slice 17)', () => {
    expect(MUSIC.forest.key).toBe('forest');
    expect(MUSIC.forest.path).toBe('assets/audio/music/rpgchip07_the_shrine_of_mysteries.ogg');
    expect(MUSIC.forest.volume).toBe(0.35);
    expect(MUSIC.forest.loop).toBe(true);
  });

  it('AC-1: the four fade durations are 1500 / 2500 / 4000 / 1500 ms', () => {
    expect(MUSIC_FADES.menuInMs).toBe(1500);
    expect(MUSIC_FADES.toBattleMs).toBe(2500);
    expect(MUSIC_FADES.toBossMs).toBe(4000);
    expect(MUSIC_FADES.outMs).toBe(1500);
  });

  it('AC-6: volume levels are [1, 0.6, 0.3, 0] and the button is 32 px with a 40 px hit area', () => {
    expect([...VOLUME_LEVELS]).toEqual([1, 0.6, 0.3, 0]);
    expect(VOLUME_LEVELS[DEFAULT_VOLUME_LEVEL]).toBe(0.6);
    expect(SOUND_BUTTON.iconSize).toBe(32);
    expect(SOUND_BUTTON.hitSize).toBe(40);
  });
});
