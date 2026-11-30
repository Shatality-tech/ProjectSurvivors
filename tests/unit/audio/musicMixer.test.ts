import { describe, expect, it } from 'vitest';
import { MusicMixer } from '../../../src/audio/rules/musicMixer';

// Slice 12 AC-1: MusicMixer. Assumes the constructor takes the list of track names (the spec does
// not give the constructor signature).
type Track = 'menu' | 'battle' | 'boss';
const makeMixer = () => new MusicMixer<Track>(['menu', 'battle', 'boss']);

describe('MusicMixer (slice 12)', () => {
  it('AC-1: starts silent: every gain 0, no current track, not fading', () => {
    const mixer = makeMixer();
    for (const t of ['menu', 'battle', 'boss'] as const) expect(mixer.gain(t)).toBe(0);
    expect(mixer.current).toBeNull();
    expect(mixer.fading).toBe(false);
  });

  it('AC-1: play(menu, 1500) then advance(750) gives menu gain sin(pi/4)', () => {
    const mixer = makeMixer();
    mixer.play('menu', 1500);
    expect(mixer.current).toBe('menu');
    expect(mixer.fading).toBe(true);
    mixer.advance(750);
    expect(mixer.gain('menu')).toBeCloseTo(Math.sin(Math.PI / 4), 9);
    mixer.advance(750);
    expect(mixer.gain('menu')).toBeCloseTo(1, 9);
    expect(mixer.fading).toBe(false);
  });

  it('AC-1: a crossfade is equal-power at every step', () => {
    const mixer = makeMixer();
    mixer.play('menu', 100);
    mixer.advance(100);
    mixer.play('battle', 2500);
    for (let elapsed = 250; elapsed <= 2500; elapsed += 250) {
      mixer.advance(250);
      const p = elapsed / 2500;
      expect(mixer.gain('battle')).toBeCloseTo(Math.sin((p * Math.PI) / 2), 9);
      expect(mixer.gain('menu')).toBeCloseTo(Math.cos((p * Math.PI) / 2), 9);
      const sum = mixer.gain('battle') ** 2 + mixer.gain('menu') ** 2;
      expect(sum).toBeCloseTo(1, 9);
    }
  });

  it('AC-1: play(battle, 2500) then advance(2500): battle 1, menu 0 and reported stopped', () => {
    const mixer = makeMixer();
    mixer.play('menu', 1500);
    mixer.advance(1500);
    expect(mixer.takeStarted('menu')).toBe(true);
    mixer.play('battle', 2500);
    expect(mixer.takeStarted('battle')).toBe(true);
    mixer.advance(2500);
    expect(mixer.gain('battle')).toBeCloseTo(1, 9);
    expect(mixer.gain('menu')).toBeCloseTo(0, 9);
    expect(mixer.takeStopped('menu')).toBe(true);
    expect(mixer.takeStopped('battle')).toBe(false);
    expect(mixer.fading).toBe(false);
  });

  it('AC-1: a newly requested track is reported started once, and the read clears the flag', () => {
    const mixer = makeMixer();
    mixer.play('menu', 1500);
    expect(mixer.takeStarted('menu')).toBe(true);
    expect(mixer.takeStarted('menu')).toBe(false);
    expect(mixer.takeStarted('battle')).toBe(false);
  });

  it('AC-1: a stopped track is reported once, and the read clears the flag', () => {
    const mixer = makeMixer();
    mixer.play('menu', 100);
    mixer.advance(100);
    mixer.stopAll(1500);
    expect(mixer.current).toBeNull();
    mixer.advance(1500);
    expect(mixer.gain('menu')).toBeCloseTo(0, 9);
    expect(mixer.takeStopped('menu')).toBe(true);
    expect(mixer.takeStopped('menu')).toBe(false);
  });

  it('AC-1: a track still fading out (not at 0) is not reported stopped', () => {
    const mixer = makeMixer();
    mixer.play('menu', 100);
    mixer.advance(100);
    mixer.stopAll(1500);
    mixer.advance(700);
    expect(mixer.gain('menu')).toBeGreaterThan(0);
    expect(mixer.takeStopped('menu')).toBe(false);
  });

  it('AC-1: stopAll fades from the current gain, with no jump, and never rises', () => {
    const mixer = makeMixer();
    mixer.play('battle', 2500);
    mixer.advance(1000);
    const before = mixer.gain('battle');
    mixer.stopAll(1500);
    expect(mixer.gain('battle')).toBe(before);
    let previous = before;
    for (let i = 0; i < 30; i += 1) {
      mixer.advance(100);
      const g = mixer.gain('battle');
      expect(g).toBeLessThanOrEqual(previous + 1e-12);
      previous = g;
    }
    expect(previous).toBeCloseTo(0, 9);
  });

  it('AC-1: a request mid-fade starts from the current gains (no gain jumps)', () => {
    const mixer = makeMixer();
    mixer.play('battle', 2500);
    mixer.advance(2500);
    mixer.play('boss', 4000);
    mixer.advance(1000);
    const battleBefore = mixer.gain('battle');
    const bossBefore = mixer.gain('boss');
    mixer.stopAll(1500);
    expect(mixer.gain('battle')).toBe(battleBefore);
    expect(mixer.gain('boss')).toBe(bossBefore);
    mixer.advance(1);
    expect(Math.abs(mixer.gain('battle') - battleBefore)).toBeLessThan(0.01);
    expect(Math.abs(mixer.gain('boss') - bossBefore)).toBeLessThan(0.01);
  });

  it('AC-1: tracks fading out never rise (dying 1 s into the boss crossfade)', () => {
    const mixer = makeMixer();
    mixer.play('battle', 2500);
    mixer.advance(2500);
    mixer.play('boss', 4000);
    mixer.advance(1000);
    mixer.stopAll(1500);
    let previousBattle = mixer.gain('battle');
    let previousBoss = mixer.gain('boss');
    for (let i = 0; i < 20; i += 1) {
      mixer.advance(100);
      expect(mixer.gain('battle')).toBeLessThanOrEqual(previousBattle + 1e-12);
      expect(mixer.gain('boss')).toBeLessThanOrEqual(previousBoss + 1e-12);
      previousBattle = mixer.gain('battle');
      previousBoss = mixer.gain('boss');
    }
    expect(previousBattle).toBeCloseTo(0, 9);
    expect(previousBoss).toBeCloseTo(0, 9);
  });

  it('AC-1: a track fading out but still audible, requested again, rises without restarting', () => {
    const mixer = makeMixer();
    mixer.play('battle', 100);
    mixer.advance(100);
    expect(mixer.takeStarted('battle')).toBe(true);
    mixer.stopAll(1500);
    mixer.advance(500);
    const mid = mixer.gain('battle');
    expect(mid).toBeGreaterThan(0);
    mixer.play('battle', 2500);
    expect(mixer.gain('battle')).toBe(mid);
    expect(mixer.takeStarted('battle')).toBe(false);
    mixer.advance(2500);
    expect(mixer.gain('battle')).toBeCloseTo(1, 9);
  });

  it('AC-1: a request after the track fully stopped starts it from the beginning again', () => {
    const mixer = makeMixer();
    mixer.play('battle', 100);
    mixer.advance(100);
    mixer.takeStarted('battle');
    mixer.stopAll(1500);
    mixer.advance(1500);
    mixer.takeStopped('battle');
    mixer.play('battle', 2500);
    expect(mixer.takeStarted('battle')).toBe(true);
  });

  it('AC-1: play of the track that is already current is a no-op (no restart)', () => {
    const mixer = makeMixer();
    mixer.play('menu', 1500);
    mixer.takeStarted('menu');
    mixer.advance(750);
    const half = mixer.gain('menu');
    mixer.play('menu', 100);
    expect(mixer.takeStarted('menu')).toBe(false);
    mixer.advance(100);
    expect(mixer.gain('menu')).toBeGreaterThan(half);
    // Still on the 1500 ms rate: 850 ms in, not 1500 ms in.
    expect(mixer.gain('menu')).toBeCloseTo(Math.sin((850 / 1500) * (Math.PI / 2)), 9);
  });

  it('AC-1: gains stay within [0, 1] for huge deltas, and advance(0) changes nothing', () => {
    const mixer = makeMixer();
    mixer.play('menu', 1500);
    mixer.advance(0);
    expect(mixer.gain('menu')).toBe(0);
    mixer.advance(1e9);
    expect(mixer.gain('menu')).toBeLessThanOrEqual(1);
    expect(mixer.gain('menu')).toBeCloseTo(1, 9);
    mixer.stopAll(1500);
    mixer.advance(1e9);
    expect(mixer.gain('menu')).toBeGreaterThanOrEqual(0);
    expect(mixer.gain('menu')).toBeCloseTo(0, 9);
  });

  it('AC-1: fading is false when all gains sit at their targets', () => {
    const mixer = makeMixer();
    mixer.play('menu', 1500);
    expect(mixer.fading).toBe(true);
    mixer.advance(1500);
    expect(mixer.fading).toBe(false);
    mixer.stopAll(1500);
    expect(mixer.fading).toBe(true);
    mixer.advance(1500);
    expect(mixer.fading).toBe(false);
  });
});
