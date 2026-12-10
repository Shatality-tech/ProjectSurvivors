import { PLAYER_STATUSES } from '../../data/playerStatuses';
import {
  PLAYER_STATUS_IDS,
  type PlayerStatusId,
  type PlayerStatusOutcome,
} from '../../player/rules/PlayerStatuses';
import type { GameScene } from '../../run/GameScene';

/** True if `id` is one of the four player status ids. */
function isPlayerStatusId(id: unknown): id is PlayerStatusId {
  return typeof id === 'string' && (PLAYER_STATUS_IDS as readonly string[]).includes(id);
}

/**
 * Puts a status on the player, as a boss would. Missing duration and strength take the status
 * defaults. Returns 'immune' for a stun refused by the stun rules. TypeError for an unknown id,
 * RangeError for a duration that is not a positive finite number or a strength outside the status's
 * range, Error after the run ended.
 */
export function applyPlayerStatus(
  run: GameScene,
  id: unknown,
  durationMs?: number,
  strength?: number,
): PlayerStatusOutcome {
  if (!isPlayerStatusId(id)) throw new TypeError(`Unknown player status: ${String(id)}`);
  const def = PLAYER_STATUSES[id];
  const duration = durationMs ?? def.defaultDurationMs;
  const power = strength ?? def.defaultStrength;
  if (!(Number.isFinite(duration) && duration > 0)) {
    throw new RangeError(`Invalid duration: ${duration}`);
  }
  if (!(Number.isFinite(power) && power > def.minStrengthExclusive && power <= def.maxStrength)) {
    throw new RangeError(`Invalid strength: ${power}`);
  }
  if (run.runSummary !== null)
    throw new Error('__test.applyPlayerStatus called after the run ended');
  return run.player.statuses.apply(id, duration, power, run.clock.elapsedMs);
}

/** `state().player.statuses`: the active statuses in the fixed order. Allocates: state() only. */
export function buildPlayerStatusList(
  run: GameScene,
): { id: PlayerStatusId; endMs: number; strength: number }[] {
  const { statuses } = run.player;
  const nowMs = run.clock.elapsedMs;
  const list: { id: PlayerStatusId; endMs: number; strength: number }[] = [];
  for (const id of PLAYER_STATUS_IDS) {
    if (statuses.isActive(id, nowMs)) {
      list.push({ id, endMs: statuses.endMs(id), strength: statuses.strength(id) });
    }
  }
  return list;
}
