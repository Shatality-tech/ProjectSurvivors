import { describe, expect, it } from 'vitest';
import { deriveSeed, gameRng, setGameSeed, type RngStream } from '../../../src/shared/rng';

// Slice 15c AC-4: new streams `pickups` (index 5) and `elites` (index 6); the existing streams are
// untouched by draws on them. The names are cast because the type gains them with this slice.

const PICKUPS = 'pickups' as RngStream;
const ELITES = 'elites' as RngStream;
const OLD_STREAMS: RngStream[] = ['spawns', 'upgrades', 'combat', 'procs', 'crits'];

const draw = (stream: RngStream, count: number): number[] => {
  const rng = gameRng(stream);
  return Array.from({ length: count }, () => rng.next());
};

describe('AC-4: pickups and elites streams', () => {
  it('AC-4: `pickups` is the stream at fixed index 5 and `elites` at index 6', () => {
    setGameSeed(321);
    expect(gameRng(PICKUPS).seed).toBe(deriveSeed(321, 5));
    expect(gameRng(ELITES).seed).toBe(deriveSeed(321, 6));
  });

  it('AC-4: the same seed gives the same pickups draws', () => {
    setGameSeed(77);
    const first = draw(PICKUPS, 20);
    setGameSeed(77);
    expect(draw(PICKUPS, 20)).toEqual(first);
  });

  it('AC-4: the new streams differ from every other stream', () => {
    setGameSeed(77);
    const sequences = [...OLD_STREAMS, PICKUPS, ELITES].map((stream) => draw(stream, 8).join());
    expect(new Set(sequences).size).toBe(sequences.length);
  });

  it("AC-4: draining pickups and elites leaves every older stream's sequence unchanged", () => {
    for (const stream of OLD_STREAMS) {
      setGameSeed(5);
      const untouched = draw(stream, 6);
      setGameSeed(5);
      draw(PICKUPS, 50);
      draw(ELITES, 50);
      expect(draw(stream, 6), stream).toEqual(untouched);
    }
  });
});
