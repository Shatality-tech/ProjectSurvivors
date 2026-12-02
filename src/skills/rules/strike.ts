import type { HitsBySize, SkillStatusOnHit, TargetSize } from './skillTypes';

/** An enemy as the splash rule sees it. `Enemy` satisfies it structurally. */
export interface SplashCandidate {
  readonly x: number;
  readonly y: number;
  readonly active: boolean;
  readonly def: { readonly radius: number };
}

/**
 * Writes into `out` the indices of every other active candidate whose edge is within `area` of the
 * target's centre (centre distance <= area + that candidate's radius, inclusive), in index order.
 * Returns how many were written, capped at `out.length`. The edge rule matters: Arcade separation
 * keeps touching enemies about 28 px apart, so a centre-to-centre rule could miss neighbours.
 * No allocation: `out` is owned by the caller.
 */
export function collectSplash(
  targetIndex: number,
  candidates: readonly SplashCandidate[],
  area: number,
  out: number[],
): number {
  const target = candidates[targetIndex];
  if (target === undefined) return 0;
  let count = 0;
  for (let i = 0; i < candidates.length && count < out.length; i++) {
    if (i === targetIndex) continue;
    const candidate = candidates[i]!;
    if (!candidate.active) continue;
    const dx = candidate.x - target.x;
    const dy = candidate.y - target.y;
    const reach = area + candidate.def.radius;
    if (dx * dx + dy * dy <= reach * reach) {
      out[count] = i;
      count++;
    }
  }
  return count;
}

/**
 * Hits a strike lands on its target: 1 without `hitsBySize`, else the size's count plus the
 * extra hits of the skill's `count` stat (count 1 = none extra).
 */
export function strikeHitCount(
  hitsBySize: HitsBySize | null,
  size: TargetSize,
  count: number,
): number {
  if (hitsBySize === null) return 1;
  return hitsBySize[size] + count - 1;
}

/** True if a roll in [0, 1) succeeds at `chancePercent`. The random draw stays with the caller. */
export function rollsStatus(chancePercent: number, roll01: number): boolean {
  return roll01 < chancePercent / 100;
}

/** True if a roll in [0, 1) throws a free weapon at `chancePercent` (Hundred Spears). */
export function rollsFreeThrow(chancePercent: number, roll01: number): boolean {
  return roll01 < chancePercent / 100;
}

/**
 * Card text for a skill's on-hit status at `level`, e.g. "25% stun 1 s" or, for a certain status,
 * "burn 3 s": only at the level the status starts (`fromLevel`), else an empty string.
 * Allocates: pick time only.
 */
export function describeStatusOnHit(
  statusOnHit: Pick<
    SkillStatusOnHit,
    'status' | 'chancePercent' | 'durationMs' | 'fromLevel'
  > | null,
  level: number,
): string {
  if (statusOnHit === null || level !== statusOnHit.fromLevel) return '';
  const seconds = statusOnHit.durationMs / 1000;
  const chance = statusOnHit.chancePercent === 100 ? '' : `${statusOnHit.chancePercent}% `;
  return `${chance}${statusOnHit.status} ${seconds} s`;
}
