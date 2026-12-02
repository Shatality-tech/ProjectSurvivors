import type { Page } from '@playwright/test';
import { FRAME_MS, HUGE_HP, unionState, type UnionState } from './union';

// Shared shapes of the slice 19f state additions
// (docs/slices/19f-dragon-breath-wind-cutter-storm-blast.md, Implementation plan 3-5):
// cones.lastAimDeg, nova.hits, strike(s).launched / landingBlasts / landingBlastHits / landingBurstsVisible.

export { FRAME_MS, HUGE_HP };

export interface StormStrikeState {
  fired: number;
  launched: number;
  landingBlasts: number;
  landingBlastHits: number;
  landingBurstsVisible: number;
}

export type WindStormState = Omit<UnionState, 'nova'> & {
  cones: { fired: number; hits: number; looksVisible: number; lastAimDeg: number | null } | null;
  nova: { blockBursts: number; hits: number } | null;
  /** The spec writes `state().strike`; the existing key is `strikes`. Both are read. */
  strikes?: StormStrikeState | null;
  strike?: StormStrikeState | null;
};

export const windStormState = (page: Page): Promise<WindStormState> =>
  unionState(page) as unknown as Promise<WindStormState>;

/** The strike counters of the state, whichever key (`strikes` or `strike`) the build uses. */
export function strikeOf(state: WindStormState): StormStrikeState {
  const strike = state.strikes ?? state.strike;
  if (strike === undefined || strike === null) throw new Error('state().strikes is missing');
  return strike;
}

/** Hp of the n-th entry of the enemy list (spawn order). */
export const hpOf = (state: WindStormState, index: number): number => state.enemyList[index]!.hp;

/** Distance of the n-th enemy to the player. */
export function distanceToPlayer(state: WindStormState, index: number): number {
  const enemy = state.enemyList[index]!;
  const player = state.player!;
  return Math.hypot(enemy.x - player.x, enemy.y - player.y);
}

/** The owned skill with `id` (fails the test when it is missing). */
export function skillOwned(state: WindStormState, id: string) {
  const skill = state.skills.find((entry) => entry.id === id);
  if (skill === undefined) throw new Error(`skill ${id} is not owned`);
  return skill;
}
