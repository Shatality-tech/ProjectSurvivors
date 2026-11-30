/** Horizontal distance (px) inside which a sprite keeps its current facing. */
export const FACING_DEAD_ZONE_PX = 4;

/**
 * Facing of a sprite whose tile looks one way when unflipped.
 * `dx` is target x minus own x. At or beyond the dead zone edge (|dx| >= FACING_DEAD_ZONE_PX) the sprite turns toward the target; inside it keeps
 * `currentFlipX`, so a target straight above or below does not flicker the sprite.
 * Returns the new flipX. No allocation.
 */
export function faceFlipX(dx: number, facesRight: boolean, currentFlipX: boolean): boolean {
  if (dx <= -FACING_DEAD_ZONE_PX) return facesRight;
  if (dx >= FACING_DEAD_ZONE_PX) return !facesRight;
  return currentFlipX;
}

/** Which way a sprite looks given its flipX and the way its unflipped tile faces. */
export function facingOf(flipX: boolean, facesRight: boolean): 'left' | 'right' {
  const looksRight = flipX ? !facesRight : facesRight;
  return looksRight ? 'right' : 'left';
}
