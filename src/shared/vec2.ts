/**
 * A 2D vector in px (or px/s for velocities). Used as a reusable output parameter: functions write
 * into a caller-owned Vec2 so hot paths allocate nothing.
 */
export interface Vec2 {
  x: number;
  y: number;
}
