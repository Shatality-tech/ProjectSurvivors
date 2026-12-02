import type { LinePoint } from './line';
import type { SplashCandidate } from './strike';

/**
 * Writes into `out` where a launched target ends up: its position moved `distance` px straight
 * away from the player. A target exactly on the player has no direction and is launched to the
 * right. The path's enemies are found with `collectOnLine` from the target to this point.
 */
export function launchPathEnd(
  targetX: number,
  targetY: number,
  playerX: number,
  playerY: number,
  distance: number,
  out: LinePoint,
): void {
  const dx = targetX - playerX;
  const dy = targetY - playerY;
  const length = Math.hypot(dx, dy);
  out.x = targetX + (length === 0 ? distance : (dx / length) * distance);
  out.y = targetY + (length === 0 ? 0 : (dy / length) * distance);
}

/**
 * Merges the enemy-index lists of the launch paths into `out`, in path order, and returns how many
 * were written (capped at `out.length`). Only the first `pathCount` paths are read, each up to its
 * entry in `pathLengths`. Every launched target (`targetIndices`, one per path) is skipped on every
 * path, so a target standing on another's path keeps its own launch. An enemy on several paths is
 * taken once, by the first: `stamps[enemyIndex]` holds the `castId` that last took it, so the array
 * is never cleared, only given a new `castId` (> 0, unique per cast) for each cast.
 */
export function mergePathHits(
  paths: readonly (readonly number[])[],
  pathLengths: readonly number[],
  pathCount: number,
  targetIndices: readonly number[],
  stamps: Uint32Array,
  castId: number,
  out: number[],
): number {
  let count = 0;
  for (let path = 0; path < pathCount; path++) {
    const indices = paths[path]!;
    const length = pathLengths[path]!;
    for (let i = 0; i < length && count < out.length; i++) {
      const enemyIndex = indices[i]!;
      if (isTarget(enemyIndex, targetIndices, pathCount)) continue;
      if (stamps[enemyIndex] === castId) continue;
      stamps[enemyIndex] = castId;
      out[count] = enemyIndex;
      count++;
    }
  }
  return count;
}

function isTarget(
  enemyIndex: number,
  targetIndices: readonly number[],
  targetCount: number,
): boolean {
  for (let i = 0; i < targetCount; i++) {
    if (targetIndices[i] === enemyIndex) return true;
  }
  return false;
}

/**
 * Writes into `out` the indices of every active candidate whose centre is within `radiusPx` of the
 * landing point (inclusive; centre distance, the enemy's own radius does not widen it), except
 * `excludedIndex` (the launched target itself; -1 excludes none), in index order. Returns how many
 * were written (capped at `out.length`). No allocation: `out` is the caller's.
 */
export function collectLandingBlastHits(
  centerX: number,
  centerY: number,
  radiusPx: number,
  excludedIndex: number,
  candidates: readonly SplashCandidate[],
  out: number[],
): number {
  const radiusSquared = radiusPx * radiusPx;
  let count = 0;
  for (let i = 0; i < candidates.length && count < out.length; i++) {
    if (i === excludedIndex) continue;
    const candidate = candidates[i]!;
    if (!candidate.active) continue;
    const dx = candidate.x - centerX;
    const dy = candidate.y - centerY;
    if (dx * dx + dy * dy > radiusSquared) continue;
    out[count] = i;
    count++;
  }
  return count;
}

/** Damage of one landing blast hit: `fraction` of the cast's hit damage (modifiers already in it). */
export function landingBlastDamage(hitDamage: number, fraction: number): number {
  return hitDamage * fraction;
}
