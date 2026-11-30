import type { Vec2 } from '../../player/rules/movement';
import { FRAME_MS } from '../../run/rules/runClock';

/** New orbit phase in degrees, in [0, 360): the old phase plus the turn of `frames` run-clock frames. */
export function advancePhase(
  phaseDegrees: number,
  degreesPerSecond: number,
  frames: number,
): number {
  const advanced = phaseDegrees + ((degreesPerSecond * FRAME_MS) / 1000) * frames;
  return ((advanced % 360) + 360) % 360;
}

/** Angle in degrees of blade `index` of `count`: phase + index * 360 / count, mod 360. RangeError unless 0 <= index < count. */
export function bladeAngle(phaseDegrees: number, index: number, count: number): number {
  if (!Number.isInteger(index) || !Number.isInteger(count) || index < 0 || index >= count) {
    throw new RangeError(`Invalid blade index ${index} of ${count}`);
  }
  return (phaseDegrees + (index * 360) / count) % 360;
}

/**
 * Writes radius * (cos, sin) of the angle into `out` and returns it. Screen coordinates (+y down),
 * so a growing angle turns clockwise on screen. No allocation.
 */
export function bladeOffset(angleDegrees: number, radius: number, out: Vec2): Vec2 {
  const radians = (angleDegrees * Math.PI) / 180;
  out.x = radius * Math.cos(radians);
  out.y = radius * Math.sin(radians);
  return out;
}

/** Per-blade memory of when each enemy slot was last hit. */
export interface RehitGate {
  /**
   * True (and records `nowMs`) if the slot holds a different life than last time or at least
   * `intervalMs` passed since the last accepted hit; a refused attempt records nothing.
   */
  tryHit(slot: number, lifeId: number, nowMs: number, intervalMs: number): boolean;
  /** Forgets every hit. */
  reset(): void;
}

/** Creates a gate for `slotCount` enemy slots (typed arrays, no allocation afterwards). */
export function createRehitGate(slotCount: number): RehitGate {
  const lastLife = new Float64Array(slotCount);
  const lastHitMs = new Float64Array(slotCount);
  return {
    tryHit(slot: number, lifeId: number, nowMs: number, intervalMs: number): boolean {
      // Life ids start at 1, so the zero-filled array means "never hit".
      if (lastLife[slot] === lifeId && nowMs - lastHitMs[slot]! < intervalMs) return false;
      lastLife[slot] = lifeId;
      lastHitMs[slot] = nowMs;
      return true;
    },
    reset(): void {
      lastLife.fill(0);
      lastHitMs.fill(0);
    },
  };
}
