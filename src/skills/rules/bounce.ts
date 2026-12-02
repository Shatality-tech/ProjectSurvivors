/** Where one thrown spear is: its position, unit flight direction, distance flown out, and leg. */
export interface BoomerangFlight {
  x: number;
  y: number;
  /** Unit direction of the outbound leg (fixed at the throw). */
  dirX: number;
  dirY: number;
  /** px flown on the outbound leg so far. */
  travelled: number;
  /** True once the spear has turned and flies back to the player. */
  returning: boolean;
}

/** What `advanceBoomerang` reports: still in the air, just turned at full range, or back at the player. */
export type BoomerangStep = 'flying' | 'turned' | 'caught';

/**
 * Moves one spear `stepPx` along its flight and says what happened. Outbound it flies straight
 * along its direction; the step that reaches `range` is clamped so the turn point is exactly
 * `range` from the throw point, the spear turns, and the rest of that step is dropped ('turned').
 * Returning it moves toward the player's current position (never past it) and is 'caught' once
 * within `catchRadius` of the player. Mutates `flight`; no allocation.
 */
export function advanceBoomerang(
  flight: BoomerangFlight,
  stepPx: number,
  playerX: number,
  playerY: number,
  range: number,
  catchRadius: number,
): BoomerangStep {
  if (!flight.returning) return advanceOutbound(flight, stepPx, range);
  const toPlayerX = playerX - flight.x;
  const toPlayerY = playerY - flight.y;
  const distance = Math.hypot(toPlayerX, toPlayerY);
  const moved = Math.min(stepPx, distance);
  if (distance > 0) {
    flight.x += (toPlayerX / distance) * moved;
    flight.y += (toPlayerY / distance) * moved;
  }
  return distance - moved <= catchRadius ? 'caught' : 'flying';
}

/**
 * Angle in radians of spear `index` of `count` in a fan: the spears are `spreadDeg` apart and the
 * fan is centred on `baseAngleRad` (an odd count has one spear exactly on it, an even count
 * straddles it).
 */
export function fanAngle(
  baseAngleRad: number,
  index: number,
  count: number,
  spreadDeg: number,
): number {
  const offsetSteps = index - (count - 1) / 2;
  return baseAngleRad + (offsetSteps * spreadDeg * Math.PI) / 180;
}

function advanceOutbound(flight: BoomerangFlight, stepPx: number, range: number): BoomerangStep {
  const remaining = range - flight.travelled;
  const reachesRange = stepPx >= remaining;
  const moved = reachesRange ? remaining : stepPx;
  flight.x += flight.dirX * moved;
  flight.y += flight.dirY * moved;
  // Set exactly rather than summed, so rounding can't leave the spear a hair short of turning.
  flight.travelled = reachesRange ? range : flight.travelled + moved;
  if (!reachesRange) return 'flying';
  flight.returning = true;
  return 'turned';
}
