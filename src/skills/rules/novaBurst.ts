import type { SkillInnerBurst } from './skillTypes';

/**
 * Damage a nova deals to an enemy whose centre is `distancePx` from the player: the inner burst's
 * multiple inside its radius (edge inclusive, as the nova's own radius is), else `damage`. A nova
 * with no inner burst (`null`) never changes the damage.
 */
export function innerBurstDamage(
  damage: number,
  distancePx: number,
  innerBurst: SkillInnerBurst | null,
): number {
  if (innerBurst === null || distancePx > innerBurst.radiusPx) return damage;
  return damage * innerBurst.damageMultiplier;
}

/**
 * True if a block-fired burst may happen at `nowMs`: no burst yet (`lastBurstMs` NaN) or the last
 * one was at least `minGapMs` ago (the gap itself is allowed). Keeps a crowd of touchers from
 * chain-firing a burst every frame.
 */
export function blockBurstDue(lastBurstMs: number, nowMs: number, minGapMs: number): boolean {
  if (Number.isNaN(lastBurstMs)) return true;
  return nowMs - lastBurstMs >= minGapMs;
}
