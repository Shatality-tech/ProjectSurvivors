export interface Vec2 {
  x: number;
  y: number;
}

/**
 * Writes the move direction into `out` and returns it (no allocation).
 * Override (ox, oy) non-zero: used, clamped to length 1 (length < 1 kept).
 * Else keys: x = right - left, y = down - up, normalised to length 1 when non-zero.
 * Throws TypeError if ox/oy not finite.
 */
export function moveDirection(
  left: boolean,
  right: boolean,
  up: boolean,
  down: boolean,
  ox: number,
  oy: number,
  out: Vec2,
): Vec2 {
  if (!Number.isFinite(ox) || !Number.isFinite(oy)) {
    throw new TypeError(`Invalid override vector: ${ox}, ${oy}`);
  }
  if (ox !== 0 || oy !== 0) {
    const len = Math.hypot(ox, oy);
    if (len > 1) {
      out.x = ox / len;
      out.y = oy / len;
    } else {
      out.x = ox;
      out.y = oy;
    }
    return out;
  }
  const x = (right ? 1 : 0) - (left ? 1 : 0);
  const y = (down ? 1 : 0) - (up ? 1 : 0);
  if (x !== 0 && y !== 0) {
    out.x = x * Math.SQRT1_2;
    out.y = y * Math.SQRT1_2;
  } else {
    out.x = x;
    out.y = y;
  }
  return out;
}
