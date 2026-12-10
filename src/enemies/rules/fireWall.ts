/** Where a Fire Wall stands: its centre and the unit vector along its long side. */
export interface WallPlacement {
  centerX: number;
  centerY: number;
  axisX: number;
  axisY: number;
}

/** A placed wall with its size, for the touch test. Preallocated by the caller. */
export interface WallRect extends WallPlacement {
  /** Half of the long side, px. */
  halfLength: number;
  /** Half of the short side, px. */
  halfThickness: number;
}

/** What `placeWall` needs: the player's position and last move direction, and the boss position. */
export interface WallPlacementInput {
  playerX: number;
  playerY: number;
  /** Unit vector of the player's last move; (0, 0) = the player has not moved yet. */
  aimX: number;
  aimY: number;
  bossX: number;
  bossY: number;
}

/**
 * Writes into `out` a wall centred `aheadPx` ahead of the player along its last move direction,
 * running perpendicular to it. With no aim the direction is boss to player ((1, 0) when they
 * coincide). No allocation.
 */
export function placeWall(input: WallPlacementInput, aheadPx: number, out: WallPlacement): void {
  let directionX = input.aimX;
  let directionY = input.aimY;
  if (directionX === 0 && directionY === 0) {
    const towardPlayerX = input.playerX - input.bossX;
    const towardPlayerY = input.playerY - input.bossY;
    const distance = Math.hypot(towardPlayerX, towardPlayerY);
    if (distance === 0) {
      directionX = 1;
    } else {
      directionX = towardPlayerX / distance;
      directionY = towardPlayerY / distance;
    }
  }
  out.centerX = input.playerX + directionX * aheadPx;
  out.centerY = input.playerY + directionY * aheadPx;
  out.axisX = -directionY;
  out.axisY = directionX;
}

/**
 * True if a circle of `radius` at (px, py) touches the wall rectangle (a distance exactly equal to
 * the radius counts). Works in the wall's own frame: along its axis and across it.
 */
export function circleTouchesWall(px: number, py: number, radius: number, rect: WallRect): boolean {
  const offsetX = px - rect.centerX;
  const offsetY = py - rect.centerY;
  const along = offsetX * rect.axisX + offsetY * rect.axisY;
  const across = -offsetX * rect.axisY + offsetY * rect.axisX;
  const gapAlong = Math.max(0, Math.abs(along) - rect.halfLength);
  const gapAcross = Math.max(0, Math.abs(across) - rect.halfThickness);
  return gapAlong * gapAlong + gapAcross * gapAcross <= radius * radius;
}
