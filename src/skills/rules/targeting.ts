import type { Vec2 } from '../../shared/vec2';

/** Anything with a position and an active flag; Enemy satisfies it structurally. */
export interface TargetCandidate {
  readonly x: number;
  readonly y: number;
  readonly active: boolean;
}

function isExcluded(index: number, excluded: readonly number[], excludedCount: number): boolean {
  for (let i = 0; i < excludedCount; i++) {
    if (excluded[i] === index) return true;
  }
  return false;
}

/**
 * Index of the closest active candidate within `range` (inclusive) of the origin; ties go to the
 * lowest index; -1 if none. Squared distances, no allocation. Candidate indices in
 * `excluded[0..excludedCount)` are skipped (used to pick the 2nd, 3rd... nearest).
 */
export function findNearestInRange(
  originX: number,
  originY: number,
  candidates: readonly TargetCandidate[],
  range: number,
  excluded?: readonly number[],
  excludedCount = 0,
): number {
  const rangeSquared = range * range;
  let bestIndex = -1;
  let bestDistanceSquared = Infinity;
  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i]!;
    if (!candidate.active) continue;
    if (excluded !== undefined && isExcluded(i, excluded, excludedCount)) continue;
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

/**
 * Index of the first bolt's target: `priorityIndex` if that candidate is active and within
 * `range` (inclusive) of the origin, else findNearestInRange(...). -1 if nothing is in range.
 * priorityIndex -1 (or out of bounds) means no priority. No allocation.
 */
export function findPriorityOrNearestInRange(
  originX: number,
  originY: number,
  candidates: readonly TargetCandidate[],
  range: number,
  priorityIndex: number,
): number {
  const priority = candidates[priorityIndex];
  if (priority !== undefined && priority.active) {
    const dx = priority.x - originX;
    const dy = priority.y - originY;
    if (dx * dx + dy * dy <= range * range) return priorityIndex;
  }
  return findNearestInRange(originX, originY, candidates, range);
}

/** A target candidate that also has hit points; `Enemy` satisfies it structurally. */
export interface ToughCandidate extends TargetCandidate {
  readonly hp: number;
}

/**
 * Index of the toughest target within `range` (inclusive) of the origin: `priorityIndex` (the boss)
 * if it is active and in range, else the active candidate in range with the most current HP; HP
 * ties go to the nearer one, then the lower index. -1 if nothing is in range. No allocation.
 */
export function findToughestInRange(
  originX: number,
  originY: number,
  candidates: readonly ToughCandidate[],
  range: number,
  priorityIndex: number,
): number {
  const rangeSquared = range * range;
  const priority = candidates[priorityIndex];
  if (priority !== undefined && priority.active) {
    const dx = priority.x - originX;
    const dy = priority.y - originY;
    if (dx * dx + dy * dy <= rangeSquared) return priorityIndex;
  }
  let bestIndex = -1;
  let bestHp = -Infinity;
  let bestDistanceSquared = Infinity;
  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i]!;
    if (!candidate.active) continue;
    const dx = candidate.x - originX;
    const dy = candidate.y - originY;
    const distanceSquared = dx * dx + dy * dy;
    if (distanceSquared > rangeSquared) continue;
    // Strict comparisons keep the lowest index when HP and distance both tie.
    const tougher = candidate.hp > bestHp;
    const sameHpButNearer = candidate.hp === bestHp && distanceSquared < bestDistanceSquared;
    if (tougher || sameHpButNearer) {
      bestIndex = i;
      bestHp = candidate.hp;
      bestDistanceSquared = distanceSquared;
    }
  }
  return bestIndex;
}

/**
 * Whether a projectile may hit an enemy. A boss-only projectile (fired at the boss) passes through
 * everything except the boss; any other projectile may hit any enemy.
 */
export function projectileMayHit(bossOnly: boolean, targetIsBoss: boolean): boolean {
  return !bossOnly || targetIsBoss;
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
