import type { SplashCandidate } from './strike';

/** A point written by `lineEnd`; owned by the caller so nothing is allocated per cast. */
export interface LinePoint {
  x: number;
  y: number;
}

/**
 * Writes into `out` the end of a line that starts at (fromX, fromY), points toward (toX, toY) and
 * is `length` px long. The target may be nearer than `length`: the line still has the full length.
 * A zero direction (target on the origin) gives the origin itself.
 */
export function lineEnd(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  length: number,
  out: LinePoint,
): void {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const distance = Math.hypot(dx, dy);
  if (distance === 0) {
    out.x = fromX;
    out.y = fromY;
    return;
  }
  out.x = fromX + (dx / distance) * length;
  out.y = fromY + (dy / distance) * length;
}

/**
 * Writes into `out` the indices of every active candidate on the segment A(ax, ay) to B(bx, by)
 * with the given half width, in index order, and returns how many were written (capped at
 * `out.length`). A candidate is on the line when its centre is no farther than
 * `halfWidth + radius` from the segment (inclusive) and is not behind A (projection t >= 0); past
 * B the distance is measured to B. No allocation: `out` is owned by the caller.
 */
export function collectOnLine(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  halfWidth: number,
  candidates: readonly SplashCandidate[],
  out: number[],
): number {
  const segmentX = bx - ax;
  const segmentY = by - ay;
  const segmentLengthSquared = segmentX * segmentX + segmentY * segmentY;
  let count = 0;
  for (let i = 0; i < candidates.length && count < out.length; i++) {
    const candidate = candidates[i]!;
    if (!candidate.active) continue;
    const offsetX = candidate.x - ax;
    const offsetY = candidate.y - ay;
    const along = offsetX * segmentX + offsetY * segmentY;
    // Behind the start: never hit, however close to the player.
    if (along < 0) continue;
    const t = segmentLengthSquared === 0 ? 0 : Math.min(1, along / segmentLengthSquared);
    const nearestX = ax + segmentX * t;
    const nearestY = ay + segmentY * t;
    const dx = candidate.x - nearestX;
    const dy = candidate.y - nearestY;
    const reach = halfWidth + candidate.def.radius;
    if (dx * dx + dy * dy <= reach * reach) {
      out[count] = i;
      count++;
    }
  }
  return count;
}

/**
 * How far a hit enemy is pulled along the thrust so it ends `pullToPx` from the player:
 * `alongPx` (its distance along the thrust from the player) minus `pullToPx`, never negative, so an
 * enemy already close, or behind the player, is not pushed outward.
 */
export function pullDistance(alongPx: number, pullToPx: number): number {
  return Math.max(0, alongPx - pullToPx);
}

/**
 * How many more thrusts of a line cast land at `nowMs`. Thrust n (0-based) is due once
 * `nowMs >= castMs + n * gapMs`; `thrustsDone` thrusts already landed. Can be more than 1 after a
 * long frame (each is still its own hit pass). A `gapMs` of 0 or less makes all remaining thrusts due
 * from `castMs` on. 0 before the cast time and once all are done.
 */
export function thrustsDue(
  castMs: number,
  gapMs: number,
  thrustCount: number,
  thrustsDone: number,
  nowMs: number,
): number {
  if (nowMs < castMs) return 0;
  // A zero or negative gap has no spacing: every remaining thrust is due at once.
  if (gapMs <= 0) return Math.max(0, thrustCount - thrustsDone);
  const dueTotal = Math.min(thrustCount, Math.floor((nowMs - castMs) / gapMs) + 1);
  return Math.max(0, dueTotal - thrustsDone);
}
