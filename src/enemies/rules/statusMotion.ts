import type { Vec2 } from '../../shared/vec2';
import type { EnemyStatuses } from './EnemyStatuses';

/** How an enemy moves this frame. */
export type MotionMode = 'pushed' | 'held' | 'wander' | 'chase';

/**
 * Picks the movement for this frame. Order: a knockback push (an outside force, it moves even a
 * frozen enemy), then held in place, then blind wandering, else chasing the player.
 */
export function motionMode(statuses: EnemyStatuses, nowMs: number): MotionMode {
  if (statuses.isPushed(nowMs)) return 'pushed';
  if (statuses.holdsPlace(nowMs)) return 'held';
  if (statuses.isActive('blind', nowMs)) return 'wander';
  return 'chase';
}

/** Blind velocity into `out`: the fixed wander direction at `blindSpeedFactor` of the speed, slowed by slow. */
export function wanderVelocity(
  statuses: EnemyStatuses,
  nowMs: number,
  speedPxPerSecond: number,
  blindSpeedFactor: number,
  out: Vec2,
): Vec2 {
  const speed = speedPxPerSecond * blindSpeedFactor * statuses.speedMultiplier(nowMs);
  out.x = statuses.wanderDirectionX * speed;
  out.y = statuses.wanderDirectionY * speed;
  return out;
}
