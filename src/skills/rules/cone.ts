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

/**
 * Picks where a densest-aim cone (Dragon Breath) points. Candidates are the active members within
 * `rangePx` plus their own radius of the origin (the reach of `collectInCone`); each candidate's direction defines a cone, and the
 * candidate whose cone holds the most candidates wins (ties: the nearer one, then the lower member
 * index). Writes the winner's unit direction into `out` and returns true, or returns false and
 * leaves `out` alone when nobody is in range. `candidateBuffer` is scratch space for the indices of
 * the candidates (it needs room for every member). A candidate centred on the origin has no
 * direction and is aimed at to the right. O(k^2) over the k candidates, once per cast; no allocation.
 */
export function pickDensestAim(
  originX: number,
  originY: number,
  rangePx: number,
  halfAngleDeg: number,
  members: readonly SplashCandidate[],
  candidateBuffer: number[],
  out: { x: number; y: number },
): boolean {
  let candidateCount = 0;
  for (let i = 0; i < members.length && candidateCount < candidateBuffer.length; i++) {
    const member = members[i]!;
    if (!member.active) continue;
    const dx = member.x - originX;
    const dy = member.y - originY;
    // Same reach as `collectInCone`: range plus the enemy's own radius.
    const reach = rangePx + member.def.radius;
    if (dx * dx + dy * dy > reach * reach) continue;
    candidateBuffer[candidateCount] = i;
    candidateCount++;
  }
  if (candidateCount === 0) return false;

  const cosHalfAngle = Math.cos((halfAngleDeg * Math.PI) / 180);
  let bestCount = -1;
  let bestDistanceSquared = Infinity;
  let bestAimX = 1;
  let bestAimY = 0;
  // Candidates are in member-index order, so a strict "better" keeps the lower index on a full tie.
  for (let a = 0; a < candidateCount; a++) {
    const aimed = members[candidateBuffer[a]!]!;
    const aimDx = aimed.x - originX;
    const aimDy = aimed.y - originY;
    const aimDistanceSquared = aimDx * aimDx + aimDy * aimDy;
    const aimLength = Math.sqrt(aimDistanceSquared);
    const aimX = aimLength === 0 ? 1 : aimDx / aimLength;
    const aimY = aimLength === 0 ? 0 : aimDy / aimLength;
    let inCone = 0;
    for (let b = 0; b < candidateCount; b++) {
      const other = members[candidateBuffer[b]!]!;
      const dx = other.x - originX;
      const dy = other.y - originY;
      const distance = Math.sqrt(dx * dx + dy * dy);
      if (distance === 0 || dx * aimX + dy * aimY >= distance * cosHalfAngle) inCone++;
    }
    const better =
      inCone > bestCount || (inCone === bestCount && aimDistanceSquared < bestDistanceSquared);
    if (!better) continue;
    bestCount = inCone;
    bestDistanceSquared = aimDistanceSquared;
    bestAimX = aimX;
    bestAimY = aimY;
  }
  out.x = bestAimX;
  out.y = bestAimY;
  return true;
}
