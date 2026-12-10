/** Scratch input of `pickFuseTarget`; the caller keeps one and refills it, so no call allocates. */
export interface FuseQuery {
  /** Enemy type that may be fused into. */
  enemyId: string;
  /** Candidates with this many fuses or more are skipped. */
  maxFuses: number;
  /** Point the target must be farthest from (the player), in px. */
  fromX: number;
  fromY: number;
}

/** What `pickFuseTarget` reads of one pool slot (an `Enemy` satisfies it structurally). */
export interface FuseCandidate {
  readonly active: boolean;
  readonly fuses: number;
  /** True for a crossing swarm member: it is never fused into. */
  readonly crossing: boolean;
  /** True for any wave event member: never fused into either. */
  readonly fromEvent: boolean;
  /** True for a boss skill's summon: never fused into either. */
  readonly summoned?: boolean;
  readonly x: number;
  readonly y: number;
  readonly def: { readonly id: string };
}

/** Sprite and hit-radius scale of an enemy with `fuses` merges: 1 with none, +`scalePerFuse` each. */
export function fusedScale(fuses: number, scalePerFuse: number): number {
  return 1 + scalePerFuse * fuses;
}

/** Numbers of the fusion rule (`FUSION_TUNING`). */
export interface FusionTuning {
  readonly maxFuses: number;
  /** Scale added per fuse. */
  readonly scalePerFuse: number;
  /** Fraction of the base HP added per fuse. */
  readonly hpPerFuse: number;
}

/**
 * Builds the defs of an enemy type for 0..`maxFuses` fuses, once at construction. Index 0 is `base`
 * itself; index n has hp times (1 + hpPerFuse n), xp times (n + 1) and the radius scaled like the sprite. Speed and
 * contact damage stay those of the base.
 */
export function buildFusedTable<T extends { hp: number; xp: number; radius: number }>(
  base: T,
  tuning: FusionTuning,
): T[] {
  const table: T[] = [base];
  for (let fuses = 1; fuses <= tuning.maxFuses; fuses++) {
    table.push({
      ...base,
      hp: base.hp * (1 + tuning.hpPerFuse * fuses),
      xp: base.xp * (fuses + 1),
      radius: base.radius * fusedScale(fuses, tuning.scalePerFuse),
    });
  }
  return table;
}

/**
 * Index of the candidate a fuse goes into: among the first `count` slots, the active one of type
 * `query.enemyId` with fewer than `query.maxFuses` fuses, not crossing, that is farthest from the query point
 * (ties: lowest index). Returns -1 when none qualifies. Allocation free.
 */
export function pickFuseTarget(
  candidates: readonly FuseCandidate[],
  count: number,
  query: FuseQuery,
): number {
  let bestIndex = -1;
  let bestDistanceSquared = -1;
  for (let i = 0; i < count; i++) {
    const candidate = candidates[i]!;
    if (!candidate.active) continue;
    if (candidate.def.id !== query.enemyId) continue;
    if (candidate.crossing || candidate.fromEvent || candidate.summoned) continue;
    if (candidate.fuses >= query.maxFuses) continue;
    const dx = candidate.x - query.fromX;
    const dy = candidate.y - query.fromY;
    const distanceSquared = dx * dx + dy * dy;
    if (distanceSquared > bestDistanceSquared) {
      bestDistanceSquared = distanceSquared;
      bestIndex = i;
    }
  }
  return bestIndex;
}
