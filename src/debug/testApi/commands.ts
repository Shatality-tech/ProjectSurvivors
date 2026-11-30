import { isEnemyId } from '../../data/enemies';
import { isUpgradeId } from '../../data/upgrades';
import { isWeaponId } from '../../data/weapons';
import type { GameScene } from '../../run/GameScene';
import { setUpgradePool, setWeaponEnabled, setWeaponsEnabled } from '../../run/runOverrides';

/**
 * The `window.__test` commands that validate their arguments. Each throws the documented error
 * type (see `TestApi` in types.ts) before changing anything. The ready check happens in install.ts.
 */

/** Error once the run has ended. Checks `runSummary`, not the GameOver scene: its launch is queued. */
function requireRunNotEnded(run: GameScene, command: string): void {
  if (run.runSummary !== null) throw new Error(`__test.${command} called after the run ended`);
}

/** Global weapons flag, or one weapon's flag with `id`. TypeError on an unknown id. */
export function setWeapons(on: boolean, id?: string): void {
  if (id === undefined) {
    setWeaponsEnabled(on);
    return;
  }
  if (typeof id !== 'string' || !isWeaponId(id)) {
    throw new TypeError(`Unknown weapon id: ${String(id)}`);
  }
  setWeaponEnabled(id, on);
}

/** Narrows the level-up catalog; null restores it. TypeError unless null or catalog ids. */
export function setUpgradePoolChecked(ids: string[] | null): void {
  if (ids === null) {
    setUpgradePool(null);
    return;
  }
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string' && isUpgradeId(id))) {
    throw new TypeError(`Invalid upgrade pool: ${String(ids)}`);
  }
  setUpgradePool(ids);
}

/** Grants XP as if collected. RangeError unless a non-negative integer. */
export function grantXp(run: GameScene, amount: number): void {
  if (!Number.isInteger(amount) || amount < 0) throw new RangeError(`Invalid XP: ${amount}`);
  requireRunNotEnded(run, 'grantXp');
  run.grantXp(amount);
}

/** Picks a level-up card. Error unless a level-up is open; RangeError unless 0..2. */
export function pickUpgrade(run: GameScene, index: number): void {
  if (run.pauseState.reason !== 'levelUp') throw new Error('No level-up is open');
  if (!Number.isInteger(index) || index < 0 || index > 2) {
    throw new RangeError(`Invalid choice index: ${index}`);
  }
  run.chooseUpgrade(index);
}

/** Drops a gem through the kill path. TypeError for a bad position, RangeError for bad XP. */
export function dropGem(run: GameScene, x: number, y: number, xp: number): void {
  if (!(Number.isFinite(x) && Number.isFinite(y))) {
    throw new TypeError(`Invalid gem position: ${String(x)}, ${String(y)}`);
  }
  if (!Number.isInteger(xp) || xp <= 0) throw new RangeError(`Invalid gem XP: ${xp}`);
  requireRunNotEnded(run, 'dropGem');
  run.gems.drop(x, y, xp);
}

/**
 * Spawns up to `count` enemies of `type` at `at`, or on the ring without it. Returns how many
 * spawned (the pool may be full). TypeError for an unknown type or a bad position, RangeError for
 * a bad count.
 */
export function spawn(
  run: GameScene,
  type: string,
  count: number,
  at?: { x: number; y: number },
): number {
  if (!isEnemyId(type)) throw new TypeError(`Unknown enemy type: ${type}`);
  if (!Number.isInteger(count) || count < 0) throw new RangeError(`Invalid count: ${count}`);
  if (at !== undefined && !(Number.isFinite(at.x) && Number.isFinite(at.y))) {
    throw new TypeError(`Invalid spawn position: ${String(at.x)}, ${String(at.y)}`);
  }
  requireRunNotEnded(run, 'spawn');
  let spawned = 0;
  for (let i = 0; i < count; i++) {
    const enemy = at ? run.enemies.spawnAt(type, at.x, at.y) : run.enemies.spawnOnRing(type);
    if (enemy === null) break;
    spawned++;
  }
  return spawned;
}
