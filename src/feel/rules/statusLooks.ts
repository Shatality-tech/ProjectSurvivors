/** Pure rules for how enemy statuses look (no Phaser, no data imports: constants are passed in). */
import type { StatusId } from '../../enemies/rules/statusTypes';

/** The part of EnemyStatuses the looks read (EnemyStatuses satisfies it structurally). */
export interface StatusQuery {
  isActive(status: StatusId, nowMs: number): boolean;
  /** True while a boss break hold runs. */
  isBroken(nowMs: number): boolean;
}

/** The icon drawn over an enemy's head. */
export type HeadIcon = 'stunStars' | 'sleepZ' | 'provokeMark';

/** Tint colour (24-bit RGB) of each status that tints the sprite. */
export interface StatusTintColors {
  readonly freeze: number;
  readonly poison: number;
  readonly burn: number;
  readonly blind: number;
}

/** No status tint: the sprite is drawn untinted. */
export const NO_STATUS_TINT = -1;

/** The one head icon to show, by priority broken (stun stars) > stun > sleep > vulnerable; null when none applies. */
export function headIconFor(statuses: StatusQuery, nowMs: number): HeadIcon | null {
  if (statuses.isBroken(nowMs) || statuses.isActive('stun', nowMs)) return 'stunStars';
  if (statuses.isActive('sleep', nowMs)) return 'sleepZ';
  if (statuses.isActive('vulnerable', nowMs)) return 'provokeMark';
  return null;
}

/**
 * The one tint to show, by priority freeze > poison > burn > blind; `NO_STATUS_TINT` when no
 * tinting status is active.
 */
export function statusTintFor(
  statuses: StatusQuery,
  nowMs: number,
  colors: StatusTintColors,
): number {
  if (statuses.isActive('freeze', nowMs)) return colors.freeze;
  if (statuses.isActive('poison', nowMs)) return colors.poison;
  if (statuses.isActive('burn', nowMs)) return colors.burn;
  if (statuses.isActive('blind', nowMs)) return colors.blind;
  return NO_STATUS_TINT;
}

/** Frame of the stun-star cycle at run-clock `nowMs`: `frameMs` per frame, looping over `frameCount`. */
export function stunStarFrame(nowMs: number, frameMs: number, frameCount: number): number {
  return Math.floor(nowMs / frameMs) % frameCount;
}

/** Vertical offset in px of the Zzz icon: a sine of `amplitudePx` with period `periodMs`, 0 at time 0. */
export function sleepBobOffset(nowMs: number, periodMs: number, amplitudePx: number): number {
  return amplitudePx * Math.sin((2 * Math.PI * nowMs) / periodMs);
}
