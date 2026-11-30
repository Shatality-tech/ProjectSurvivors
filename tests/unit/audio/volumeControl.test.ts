import { describe, expect, it } from 'vitest';
import {
  clickVolume,
  effectiveVolume,
  isMuted,
  toggleMuteKey,
  type VolumeState,
} from '../../../src/audio/rules/volumeControl';

// Slice 12 AC-6: pure volume rules. Levels [1, 0.6, 0.3, 0]; index 3 is muted.
const LEVELS = [1, 0.6, 0.3, 0] as const;
const COUNT = LEVELS.length;
const start: VolumeState = { level: 0, mutedByKey: false };

describe('volumeControl (slice 12)', () => {
  it('AC-6: the level starts at 0 (100 %) and is not muted', () => {
    expect(isMuted(start, COUNT)).toBe(false);
    expect(effectiveVolume(start, LEVELS)).toBe(1);
  });

  it('AC-6: clicking cycles 1, 0.6, 0.3, muted, then back to 1', () => {
    let s = start;
    const volumes: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      s = clickVolume(s, COUNT);
      volumes.push(effectiveVolume(s, LEVELS));
    }
    expect(volumes).toEqual([0.6, 0.3, 0, 1, 0.6]);
  });

  it('AC-6: the muted level (index 3) is muted with volume 0', () => {
    const s: VolumeState = { level: 3, mutedByKey: false };
    expect(isMuted(s, COUNT)).toBe(true);
    expect(effectiveVolume(s, LEVELS)).toBe(0);
  });

  it('AC-6: M mutes and keeps the level; the second M goes back to that level', () => {
    const level1: VolumeState = { level: 1, mutedByKey: false };
    const muted = toggleMuteKey(level1, COUNT);
    expect(isMuted(muted, COUNT)).toBe(true);
    expect(effectiveVolume(muted, LEVELS)).toBe(0);
    expect(muted.level).toBe(1);
    const back = toggleMuteKey(muted, COUNT);
    expect(isMuted(back, COUNT)).toBe(false);
    expect(back.level).toBe(1);
    expect(effectiveVolume(back, LEVELS)).toBe(0.6);
  });

  it('AC-6: M from the muted level 3 unmutes to 100 % (level 0)', () => {
    const s = toggleMuteKey({ level: 3, mutedByKey: false }, COUNT);
    expect(isMuted(s, COUNT)).toBe(false);
    expect(s.level).toBe(0);
    expect(effectiveVolume(s, LEVELS)).toBe(1);
  });

  it('AC-6: a click while muted by M unmutes at the current level and does not step down', () => {
    const muted = toggleMuteKey({ level: 1, mutedByKey: false }, COUNT);
    const clicked = clickVolume(muted, COUNT);
    expect(isMuted(clicked, COUNT)).toBe(false);
    expect(clicked.level).toBe(1);
    expect(effectiveVolume(clicked, LEVELS)).toBe(0.6);
  });

  it('AC-6: a click while muted by M at level 0 stays at 100 %', () => {
    const muted = toggleMuteKey(start, COUNT);
    const clicked = clickVolume(muted, COUNT);
    expect(clicked.level).toBe(0);
    expect(effectiveVolume(clicked, LEVELS)).toBe(1);
  });

  it('AC-6: the functions are pure (the input state is not changed)', () => {
    const s: VolumeState = { level: 1, mutedByKey: false };
    clickVolume(s, COUNT);
    toggleMuteKey(s, COUNT);
    expect(s).toEqual({ level: 1, mutedByKey: false });
  });

  it('AC-6: M twice returns to the starting state', () => {
    const twice = toggleMuteKey(toggleMuteKey(start, COUNT), COUNT);
    expect(twice).toEqual(start);
  });
});
