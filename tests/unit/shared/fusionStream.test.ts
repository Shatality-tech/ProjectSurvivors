import { describe, expect, it } from 'vitest';
import { deriveSeed, gameRng, setGameSeed, type RngStream } from '../../../src/shared/rng';

// Slice 15d AC-3: new stream `fusions` at fixed index 7; the other streams are untouched by it.

const OTHER_STREAMS: RngStream[] = [
  'spawns',
  'upgrades',
  'combat',
  'procs',
  'crits',
  'pickups',
  'elites',
];

const draw = (stream: RngStream, count: number): number[] => {
  const rng = gameRng(stream);
  return Array.from({ length: count }, () => rng.next());
};

describe('AC-3: fusions stream', () => {
  it('AC-3: `fusions` is the stream at fixed index 7', () => {
    setGameSeed(321);
    expect(gameRng('fusions').seed).toBe(deriveSeed(321, 7));
    setGameSeed(1);
  });

  it('AC-3: the same seed gives the same draws', () => {
    setGameSeed(77);
    const first = draw('fusions', 20);
    setGameSeed(77);
    expect(draw('fusions', 20)).toEqual(first);
    setGameSeed(1);
  });

  it('AC-3: it differs from every other stream', () => {
    setGameSeed(77);
    const streams: RngStream[] = [...OTHER_STREAMS, 'fusions'];
    const sequences = streams.map((stream) => draw(stream, 8).join());
    expect(new Set(sequences).size).toBe(sequences.length);
    setGameSeed(1);
  });

  it('AC-3: draining fusions leaves every other stream sequence unchanged', () => {
    for (const stream of OTHER_STREAMS) {
      setGameSeed(5);
      const untouched = draw(stream, 6);
      setGameSeed(5);
      draw('fusions', 50);
      expect(draw(stream, 6)).toEqual(untouched);
    }
    setGameSeed(1);
  });
});
