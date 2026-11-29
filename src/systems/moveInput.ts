export interface MoveVector {
  x: number;
  y: number;
}

const override: MoveVector = { x: 0, y: 0 };

/** Throws TypeError if x or y is not finite; state unchanged then. (0,0) clears. */
export function setMoveOverride(x: number, y: number): void {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new TypeError(`Invalid move vector: ${x}, ${y}`);
  }
  override.x = x;
  override.y = y;
}

/** Live module-level object (no allocation). */
export function getMoveOverride(): Readonly<MoveVector> {
  return override;
}
