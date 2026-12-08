import { ENEMIES, FUSION_TUNING, type EnemyDef, type EnemyId } from '../data/enemies';
import type { Player } from '../player/Player';
import type { Enemy } from './Enemy';
import { buildFusedTable, fusedScale, pickFuseTarget, type FuseQuery } from './rules/fusion';

/**
 * Folds a spawn that is due at the alive cap into an existing enemy of the same kind instead of
 * dropping it. Only regular slots are scanned, so the boss and the elite never fuse.
 */
export class EnemyFusion {
  /** Fusions this run. */
  total = 0;
  /** Per enemy type, its defs for 0..maxFuses fuses; built once so a fuse allocates nothing. */
  private readonly fusedDefs: Record<EnemyId, EnemyDef[]>;
  private readonly query: FuseQuery = {
    enemyId: '',
    maxFuses: FUSION_TUNING.maxFuses,
    fromX: 0,
    fromY: 0,
  };

  constructor(
    private readonly members: readonly Enemy[],
    private readonly regularPoolSize: number,
    private readonly player: Player,
  ) {
    // The cast is safe: the loop below fills every key of ENEMIES, which is exactly `EnemyId`.
    const fusedDefs = {} as Record<EnemyId, EnemyDef[]>;
    for (const id of Object.keys(ENEMIES) as EnemyId[]) {
      fusedDefs[id] = buildFusedTable(ENEMIES[id], FUSION_TUNING);
    }
    this.fusedDefs = fusedDefs;
  }

  /**
   * Fuses one spawn of type `id` into the active regular enemy of that type farthest from the
   * player. Returns false (nothing happens) when every one of that type is at the fuse limit or none is alive.
   */
  fuseInto(id: EnemyId): boolean {
    this.query.enemyId = id;
    this.query.fromX = this.player.x;
    this.query.fromY = this.player.y;
    const index = pickFuseTarget(this.members, this.regularPoolSize, this.query);
    if (index < 0) return false;
    const enemy = this.members[index]!;
    const nextFuses = enemy.fuses + 1;
    const fusedDef = this.fusedDefs[id][nextFuses];
    if (fusedDef === undefined) return false;
    enemy.fuse(
      fusedDef,
      fusedScale(nextFuses, FUSION_TUNING.scalePerFuse),
      ENEMIES[id].hp * FUSION_TUNING.hpPerFuse,
    );
    this.total++;
    return true;
  }

  /** Regular enemies alive with at least one fuse (test state only). */
  aliveCount(): number {
    let count = 0;
    for (let i = 0; i < this.regularPoolSize; i++) {
      const enemy = this.members[i]!;
      if (enemy.active && enemy.fuses > 0) count++;
    }
    return count;
  }

  /** Largest fuse count among the regular enemies alive; 0 when none (test state only). */
  maxFusesAlive(): number {
    let largest = 0;
    for (let i = 0; i < this.regularPoolSize; i++) {
      const enemy = this.members[i]!;
      if (enemy.active && enemy.fuses > largest) largest = enemy.fuses;
    }
    return largest;
  }
}
