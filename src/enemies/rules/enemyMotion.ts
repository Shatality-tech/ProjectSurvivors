import type { Vec2 } from '../../player/rules/movement';

/** Velocity of length `speed` from (ex, ey) toward (px, py), written into `out`; (0, 0) if the points coincide. */
export function chaseVelocity(
  ex: number,
  ey: number,
  px: number,
  py: number,
  speed: number,
  out: Vec2,
): Vec2 {
  const dx = px - ex;
  const dy = py - ey;
  const distance = Math.hypot(dx, dy);
  if (distance === 0) {
    out.x = 0;
    out.y = 0;
  } else {
    out.x = (dx / distance) * speed;
    out.y = (dy / distance) * speed;
  }
  return out;
}

/** True if the distance between the points is strictly greater than `radius`. Squared math, no sqrt. */
export function isBeyondRadius(
  ex: number,
  ey: number,
  px: number,
  py: number,
  radius: number,
): boolean {
  const dx = ex - px;
  const dy = ey - py;
  return dx * dx + dy * dy > radius * radius;
}

/** Point (cx + r cos a, cy + r sin a) written into `out`. Angle in radians. */
export function pointOnRing(
  cx: number,
  cy: number,
  radius: number,
  angle: number,
  out: Vec2,
): Vec2 {
  out.x = cx + radius * Math.cos(angle);
  out.y = cy + radius * Math.sin(angle);
  return out;
}
