import type { SplashCandidate } from './strike';

/**
 * Writes into `out` the indices of every active candidate inside a cone, in index order, and
 * returns how many were written (capped at `out.length`). The cone starts at (originX, originY),
 * points along the aim, reaches `range` px and spans `halfAngleDeg` to each side of the aim.
 * A candidate is inside when its centre is within `range + radius` of the origin (inclusive) and
 * the angle between the aim and the direction to its centre is at most `halfAngleDeg`; a candidate
 * centred on the origin has no direction and always counts. (aimX, aimY) must be a unit vector:
 * the angle test compares the dot product with `distance * cos(halfAngle)`. No allocation: `out`
 * is owned by the caller.
 */
export function collectInCone(
  originX: number,
  originY: number,
  aimX: number,
  aimY: number,
  range: number,
  halfAngleDeg: number,
  candidates: readonly SplashCandidate[],
  out: number[],
): number {
  const coversEveryDirection = halfAngleDeg >= 180;
  const cosHalfAngle = Math.cos((halfAngleDeg * Math.PI) / 180);
  let count = 0;
  for (let i = 0; i < candidates.length && count < out.length; i++) {
    const candidate = candidates[i]!;
    if (!candidate.active) continue;
    const dx = candidate.x - originX;
    const dy = candidate.y - originY;
    const distanceSquared = dx * dx + dy * dy;
    const reach = range + candidate.def.radius;
    if (distanceSquared > reach * reach) continue;
    if (distanceSquared > 0 && !coversEveryDirection) {
      const alongAim = dx * aimX + dy * aimY;
      if (alongAim < Math.sqrt(distanceSquared) * cosHalfAngle) continue;
    }
    out[count] = i;
    count++;
  }
  return count;
}
