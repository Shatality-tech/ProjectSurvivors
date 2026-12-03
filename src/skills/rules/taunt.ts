/**
 * How far a taunt pulls an enemy `distancePx` from the player (centre to centre): `pullPx`, but
 * never so far that it ends closer than `stopAtPx` or than `contactGapPx` (the two bodies'
 * radii added, so a pulled enemy never overlaps the player). 0 for an enemy already at or inside
 * that distance; never negative.
 */
export function tauntPullDistance(
  distancePx: number,
  taunt: { readonly pullPx: number; readonly stopAtPx: number },
  contactGapPx: number,
): number {
  const closestPx = Math.max(taunt.stopAtPx, contactGapPx);
  return Math.max(0, Math.min(taunt.pullPx, distancePx - closestPx));
}
