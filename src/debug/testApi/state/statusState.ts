import { STATUS_IDS, type StatusId } from '../../../enemies/rules/statusTypes';
import type { GameScene } from '../../../run/GameScene';
import type { TestState } from '../types';
import { buildLooksState, emptyLooksState } from './statusLookState';

/** `state().statuses` before any run exists. */
export function emptyStatusState(): TestState['statuses'] {
  return { list: [], boss: [], counts: zeroCounts(), looks: emptyLooksState() };
}

/**
 * `state().statuses`: active status ids per entry of `enemyList` (same order), the boss's, and how
 * many enemies (regular + boss) carry each status. Allocates: tests only.
 */
export function buildStatusState(run: GameScene): TestState['statuses'] {
  const nowMs = run.clock.elapsedMs;
  const counts = zeroCounts();
  const list: StatusId[][] = [];
  const members = run.enemies.members();
  for (let i = 0; i < members.length; i++) {
    const enemy = members[i]!;
    if (!enemy.active || i === run.enemies.bossIndex) continue;
    const ids: StatusId[] = [];
    enemy.statuses.appendActiveIds(nowMs, ids);
    for (const id of ids) counts[id]++;
    list.push(ids);
  }
  const boss: StatusId[] = [];
  if (run.enemies.bossAlive()) {
    run.enemies.boss.statuses.appendActiveIds(nowMs, boss);
    for (const id of boss) counts[id]++;
  }
  return { list, boss, counts, looks: buildLooksState(run) };
}

function zeroCounts(): Record<StatusId, number> {
  const counts = {} as Record<StatusId, number>;
  for (const id of STATUS_IDS) counts[id] = 0;
  return counts;
}
