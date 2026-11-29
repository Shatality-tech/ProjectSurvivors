import type { Vec2 } from './movement';

/** Anything with a position and an active flag; Enemy satisfies it structurally. */
export interface TargetCandidate {
  readonly x: number;
  readonly y: number;
  readonly active: boolean;
}

/**
 * Index of the closest active candidate within `range` (inclusive) of the origin; ties go to the
 * lowest index; -1 if none. Squared distances, no allocation.
 */
export function findNearestInRange(
  originX: number,
  originY: number,
  candidates: readonly TargetCandidate[],
  range: number,
): number {
  const rangeSquared = range * range;
  let bestIndex = -1;
  let bestDistanceSquared = Infinity;
  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i]!;
    if (!candidate.active) continue;
    const dx = candidate.x - originX;
    const dy = candidate.y - originY;
    const distanceSquared = dx * dx + dy * dy;
    // Strict < keeps the lowest index on ties.
    if (distanceSquared <= rangeSquared && distanceSquared < bestDistanceSquared) {
      bestIndex = i;
      bestDistanceSquared = distanceSquared;
    }
  }
  return bestIndex;
}

/** Velocity of length `speed` from (fromX, fromY) toward (toX, toY), written into `out`. Same point gives (speed, 0). */
export function aimVelocity(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  speed: number,
  out: Vec2,
): Vec2 {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const distance = Math.hypot(dx, dy);
  if (distance === 0) {
    out.x = speed;
    out.y = 0;
  } else {
    out.x = (dx / distance) * speed;
    out.y = (dy / distance) * speed;
  }
  return out;
}
