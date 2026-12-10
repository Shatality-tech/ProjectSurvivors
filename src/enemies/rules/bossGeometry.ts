import type { BossView } from './bossTypes';

/** True if a circle of `radius` at (bx, by) lies fully inside the `view` centred on (px, py). */
export function isFullyOnScreen(
  bx: number,
  by: number,
  radius: number,
  px: number,
  py: number,
  view: BossView,
): boolean {
  return (
    Math.abs(bx - px) + radius <= view.widthPx / 2 &&
    Math.abs(by - py) + radius <= view.heightPx / 2
  );
}

/**
 * True if the player centre (px, py) is within `radius` of the path the boss swept: the segment
 * from its locked origin to its current centre. A point ahead of the boss is hit only once it is
 * within `radius` of the boss itself.
 */
export function rushHits(
  originX: number,
  originY: number,
  bossX: number,
  bossY: number,
  px: number,
  py: number,
  radius: number,
): boolean {
  const pathX = bossX - originX;
  const pathY = bossY - originY;
  const pathLengthSquared = pathX * pathX + pathY * pathY;
  let along = 0;
  if (pathLengthSquared > 0) {
    along = ((px - originX) * pathX + (py - originY) * pathY) / pathLengthSquared;
    along = Math.min(1, Math.max(0, along));
  }
  const offsetX = px - (originX + pathX * along);
  const offsetY = py - (originY + pathY * along);
  return offsetX * offsetX + offsetY * offsetY <= radius * radius;
}

/** Writes point `index` of `count` evenly spaced on a circle around (cx, cy) into `out`; index 0 is at angle 0. */
export function summonPoint(
  cx: number,
  cy: number,
  count: number,
  radius: number,
  index: number,
  out: { x: number; y: number },
): void {
  const angle = (index * 2 * Math.PI) / count;
  out.x = cx + Math.cos(angle) * radius;
  out.y = cy + Math.sin(angle) * radius;
}
