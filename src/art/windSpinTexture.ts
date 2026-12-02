import type Phaser from 'phaser';

/** Width in px of Wind Cutter's outer ring stroke. */
const OUTER_RING_STROKE_PX = 3;
/** Width in px of each crescent arc. */
const CRESCENT_STROKE_PX = 7;
/** Radius of the crescents as a fraction of the texture radius (inside the outer ring). */
const CRESCENT_RADIUS_FRACTION = 0.68;
/** How far round each crescent reaches, in degrees (two of them sit opposite each other). */
const CRESCENT_SWEEP_DEG = 110;

/**
 * Draws Wind Cutter's ring in a 2r x 2r area: a thin ring just inside the edge and two thick
 * crescent arcs opposite each other. The ring is turned at runtime, so the crescents read as a spin.
 */
export function drawWindSpinRing(
  graphics: Phaser.GameObjects.Graphics,
  radius: number,
  color: number,
): void {
  graphics.lineStyle(OUTER_RING_STROKE_PX, color, 1);
  graphics.strokeCircle(radius, radius, radius - 2);
  graphics.lineStyle(CRESCENT_STROKE_PX, color, 1);
  const sweepRad = (CRESCENT_SWEEP_DEG * Math.PI) / 180;
  for (let crescent = 0; crescent < 2; crescent++) {
    const startRad = crescent * Math.PI;
    graphics.beginPath();
    graphics.arc(radius, radius, radius * CRESCENT_RADIUS_FRACTION, startRad, startRad + sweepRad);
    graphics.strokePath();
  }
}
