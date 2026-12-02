import { describe, expect, it } from 'vitest';
import { advanceBoomerang, fanAngle } from '../../../src/skills/rules/bounce';

// Slice 19c AC-3 (Spear Boomerang, kind `bounce`): out/back path, turn at range, fan angles.

const RANGE = 300;
const CATCH_RADIUS = 20;
const SPEED_PER_FRAME = 500 / 60; // 500 px/s at 60 fps

interface Flight {
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  travelled: number;
  returning: boolean;
}

/** A spear thrown from (fromX, fromY) along the unit direction (dirX, dirY). */
function thrown(fromX = 0, fromY = 0, dirX = 1, dirY = 0): Flight {
  return { x: fromX, y: fromY, dirX, dirY, travelled: 0, returning: false };
}

/** One advance with the player standing at (playerX, playerY). */
function advance(flight: Flight, stepPx: number, playerX = 0, playerY = 0, range = RANGE) {
  return advanceBoomerang(flight, stepPx, playerX, playerY, range, CATCH_RADIUS);
}

describe('AC-3: advanceBoomerang, outbound leg', () => {
  it('AC-3: flies straight along its direction and counts the distance travelled', () => {
    const flight = thrown();
    expect(advance(flight, 10)).toBe('flying');
    expect(flight.x).toBeCloseTo(10, 9);
    expect(flight.y).toBeCloseTo(0, 9);
    expect(flight.travelled).toBeCloseTo(10, 9);
    expect(flight.returning).toBe(false);
  });

  it('AC-3: a diagonal throw keeps its direction (3-4-5): 10 px moves 6, 8', () => {
    const flight = thrown(0, 0, 0.6, 0.8);
    expect(advance(flight, 10)).toBe('flying');
    expect(flight.x).toBeCloseTo(6, 9);
    expect(flight.y).toBeCloseTo(8, 9);
  });

  it('AC-3: an offset throw point is added back', () => {
    const flight = thrown(100, 50, 0, 1);
    advance(flight, 25, 100, 50);
    expect(flight.x).toBeCloseTo(100, 9);
    expect(flight.y).toBeCloseTo(75, 9);
  });

  it('AC-3: does not stop at an enemy: only the range ends the outbound leg (the function takes no enemy input)', () => {
    const flight = thrown();
    for (let i = 0; i < 5; i++) expect(advance(flight, 50)).toBe('flying');
    expect(flight.x).toBeCloseTo(250, 9);
    expect(flight.returning).toBe(false);
  });

  it('AC-3: the call that reaches the range exactly reports "turned" and the spear is at 300', () => {
    const flight = thrown();
    for (let i = 0; i < 5; i++) advance(flight, 50); // 250
    expect(advance(flight, 50)).toBe('turned');
    expect(flight.x).toBeCloseTo(300, 9);
    expect(flight.returning).toBe(true);
  });

  it('AC-3: a step that would overshoot the range is clamped so the turn point is exactly range from the throw point', () => {
    const flight = thrown();
    advance(flight, 290);
    expect(advance(flight, 20)).toBe('turned');
    expect(flight.x).toBeCloseTo(300, 9);
    expect(flight.y).toBeCloseTo(0, 9);
    expect(flight.travelled).toBeCloseTo(300, 9);
    expect(flight.returning).toBe(true);
  });

  it('AC-3: a huge first step (500 px at range 300) also turns exactly at 300, never past it', () => {
    const flight = thrown();
    expect(advance(flight, 500)).toBe('turned');
    expect(flight.x).toBeCloseTo(300, 9);
  });

  it('AC-3: a diagonal throw is clamped on its own axis (range 300 along (0.6, 0.8) turns at (180, 240))', () => {
    const flight = thrown(0, 0, 0.6, 0.8);
    expect(advance(flight, 400)).toBe('turned');
    expect(flight.x).toBeCloseTo(180, 9);
    expect(flight.y).toBeCloseTo(240, 9);
  });

  it('AC-3: a longer range (L4: +60 px = 360) turns later', () => {
    const flight = thrown();
    expect(advance(flight, 320, 0, 0, 360)).toBe('flying');
    expect(advance(flight, 100, 0, 0, 360)).toBe('turned');
    expect(flight.x).toBeCloseTo(360, 9);
  });
});

describe('AC-3: advanceBoomerang, return leg', () => {
  /** A flight that has just turned at (300, 0). */
  function turned(): Flight {
    const flight = thrown();
    advance(flight, 300);
    expect(flight.returning).toBe(true);
    return flight;
  }

  it('AC-3: flies back toward the player, stepPx per call', () => {
    const flight = turned();
    expect(advance(flight, 100)).toBe('flying');
    expect(flight.x).toBeCloseTo(200, 9);
    expect(flight.y).toBeCloseTo(0, 9);
  });

  it('AC-3: flies toward the player current position, not the throw point (the player moved down 100 px)', () => {
    const flight = turned();
    const before = Math.hypot(flight.x - 0, flight.y - 100);
    expect(advance(flight, 50, 0, 100)).toBe('flying');
    const after = Math.hypot(flight.x - 0, flight.y - 100);
    expect(before - after).toBeCloseTo(50, 6);
    expect(flight.y).toBeGreaterThan(0);
  });

  it('AC-3: follows a player who keeps moving: each call re-aims', () => {
    const flight = turned();
    advance(flight, 50, 0, 100);
    const yAfterFirst = flight.y;
    advance(flight, 50, 0, -100);
    expect(flight.y).toBeLessThan(yAfterFirst);
  });

  it('AC-3: is caught when it comes within the catch radius (20 px) of the player', () => {
    const flight = thrown();
    flight.x = 30;
    flight.returning = true;
    flight.travelled = RANGE;
    expect(advance(flight, 5)).toBe('flying'); // 25 px left
    expect(advance(flight, 10)).toBe('caught'); // 15 px left
  });

  it('AC-3: a step that would overshoot the player is caught, not flown past', () => {
    const flight = turned();
    expect(advance(flight, 1000)).toBe('caught');
    expect(Math.hypot(flight.x, flight.y)).toBeLessThanOrEqual(CATCH_RADIUS + 1e-9);
  });

  it('AC-3: a spear that turns next to the player (the player walked out to meet it) is caught on the next advance', () => {
    const flight = turned(); // at (300, 0)
    expect(advance(flight, 1, 300, 5)).toBe('caught');
  });

  it('AC-3: the full round trip at 500 px/s takes about 1.2 s (out 300 px, back to the catch radius)', () => {
    const flight = thrown();
    let frames = 0;
    let result: ReturnType<typeof advance> = 'flying';
    while (result !== 'caught' && frames < 1000) {
      result = advance(flight, SPEED_PER_FRAME);
      frames++;
    }
    expect(result).toBe('caught');
    const seconds = frames / 60;
    expect(seconds).toBeGreaterThan(1.1);
    expect(seconds).toBeLessThan(1.3);
  });
});

describe('AC-3: fanAngle (spears fan out 20 degrees apart around the aim, the middle one on the target)', () => {
  const BASE = 0.7; // radians
  const SPREAD = 20;
  const degrees = (radians: number): number => (radians * 180) / Math.PI;
  const fan = (count: number): number[] =>
    Array.from({ length: count }, (_unused, index) => fanAngle(BASE, index, count, SPREAD));

  it('AC-3: one spear goes straight at the aim', () => {
    expect(fan(1)[0]).toBeCloseTo(BASE, 9);
  });

  it('AC-3: three spears: one at the aim and one 20 degrees to each side', () => {
    const angles = fan(3).sort((a, b) => a - b);
    expect(angles[1]).toBeCloseTo(BASE, 9);
    expect(degrees(angles[1]! - angles[0]!)).toBeCloseTo(20, 6);
    expect(degrees(angles[2]! - angles[1]!)).toBeCloseTo(20, 6);
  });

  it('AC-3: the middle spear of three is index 1', () => {
    expect(fanAngle(BASE, 1, 3, SPREAD)).toBeCloseTo(BASE, 9);
  });

  it('AC-3: two spears straddle the aim, 20 degrees apart (10 each side)', () => {
    const angles = fan(2).sort((a, b) => a - b);
    expect(degrees(angles[1]! - angles[0]!)).toBeCloseTo(20, 6);
    expect((angles[0]! + angles[1]!) / 2).toBeCloseTo(BASE, 9);
  });

  it('AC-3: four spears are 20 degrees apart in a row, centred on the aim', () => {
    const angles = fan(4).sort((a, b) => a - b);
    for (let i = 1; i < 4; i++) expect(degrees(angles[i]! - angles[i - 1]!)).toBeCloseTo(20, 6);
    expect((angles[0]! + angles[3]!) / 2).toBeCloseTo(BASE, 9);
  });

  it('AC-3: rotating the aim rotates every spear by the same angle', () => {
    expect(fanAngle(1, 0, 3, SPREAD) - fanAngle(0, 0, 3, SPREAD)).toBeCloseTo(1, 9);
  });
});
