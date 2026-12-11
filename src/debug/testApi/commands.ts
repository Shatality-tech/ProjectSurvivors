import { isEnemyId } from '../../data/enemies';
import { STAGES } from '../../data/stages';
import { STATUS_TUNING } from '../../data/statuses';
import type { Enemy } from '../../enemies/Enemy';
import { isStatusId, type StatusApplication, type StatusId } from '../../enemies/rules/statusTypes';
import { isUpgradeId } from '../../data/upgrades';
import { BOSSES } from '../../data/bosses';
import { isSkillId } from '../../data/skills';
import { PICKUPS } from '../../data/pickups';
import type { FloorItemKind } from '../../progression/Pickup';
import type { GameScene } from '../../run/GameScene';
import {
  setBossSkillIds,
  setStatsOverride,
  setUpgradePool,
  setSkillEnabled,
  setSkillsEnabled,
} from '../../run/runOverrides';
import { STAT_IDS, type StatId, type StatValues } from '../../progression/rules/stats';
import { STAT_COST } from '../../data/stats';
import type { SpawnOptions, StatusOptions, StatusHookTarget } from './types';

/** Which option names each status accepts besides `durationMs` (knockback has no duration). */
const STRENGTH_OPTION: Partial<Record<StatusId, 'strength' | 'damagePerTick' | 'distance'>> = {
  knockback: 'distance',
  slow: 'strength',
  poison: 'damagePerTick',
  burn: 'damagePerTick',
  vulnerable: 'strength',
  weakened: 'strength',
};

const ALL_OPTION_NAMES = [
  'durationMs',
  'strength',
  'damagePerTick',
  'distance',
  'sourceX',
  'sourceY',
] as const;

/**
 * The `window.__test` commands that validate their arguments. Each throws the documented error
 * type (see `TestApi` in types.ts) before changing anything. The ready check happens in install.ts.
 */

/** Error once the run has ended. Checks `runSummary`, not the GameOver scene: its launch is queued. */
function requireRunNotEnded(run: GameScene, command: string): void {
  if (run.runSummary !== null) throw new Error(`__test.${command} called after the run ended`);
}

/** Global skills flag, or one skill's flag with `id`. TypeError on an unknown id. */
export function setSkills(on: boolean, id?: string): void {
  if (id === undefined) {
    setSkillsEnabled(on);
    return;
  }
  if (typeof id !== 'string' || !isSkillId(id)) {
    throw new TypeError(`Unknown skill id: ${String(id)}`);
  }
  setSkillEnabled(id, on);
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

/** Every skill id of every boss, built once. */
const KNOWN_BOSS_SKILL_IDS: ReadonlySet<string> = new Set(
  Object.values(BOSSES).flatMap((def) =>
    def === undefined ? [] : def.skills.map((skill) => skill.id),
  ),
);

/** Restricts which boss skills may be chosen; null = all, [] = none. TypeError unless null or strings. */
export function setBossSkillsChecked(ids: string[] | null): void {
  if (ids !== null && (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string'))) {
    throw new TypeError(`Invalid boss skill ids: ${String(ids)}`);
  }
  if (ids !== null) {
    for (const id of ids) {
      if (!KNOWN_BOSS_SKILL_IDS.has(id)) throw new TypeError(`Unknown boss skill id: ${id}`);
    }
  }
  setBossSkillIds(ids === null ? null : [...ids]);
}

/**
 * Jumps the running run to stage `index` in place (see `StageSystem.jumpTo`). RangeError unless an
 * integer in 1..STAGES.length. Allowed mid-run and during a transition.
 */
export function setStage(run: GameScene, index: number): void {
  requireRunNotEnded(run, 'setStage');
  if (!Number.isInteger(index) || index < 1 || index > STAGES.length) {
    throw new RangeError(`Invalid stage: ${String(index)} (1..${STAGES.length})`);
  }
  run.jumpToStage(index);
}

/** Fires wave event `index` of the current stage now (see `StageSystem.fireWaveEvent`). */
export function startWaveEvent(run: GameScene, index: number): void {
  requireRunNotEnded(run, 'startWaveEvent');
  run.stages.fireWaveEvent(index);
}

/** Grants XP as if collected. RangeError unless a non-negative integer. */
export function grantXp(run: GameScene, amount: number): void {
  if (!Number.isInteger(amount) || amount < 0) throw new RangeError(`Invalid XP: ${amount}`);
  requireRunNotEnded(run, 'grantXp');
  run.grantXp(amount);
}

/**
 * Picks a level-up card. Error unless a level-up is open; RangeError unless 0..2, or 3 while an
 * evolution card is offered (on an MVP pick: unless an index of one of its monster cards).
 */
export function pickUpgrade(run: GameScene, index: number): void {
  if (run.pauseState.reason !== 'levelUp') throw new Error('No level-up is open');
  // On an MVP pick the progression system validates the index against the monster cards.
  const highestIndex = run.progression.evolutionChoice === null ? 2 : 3;
  if (
    !run.progression.isMvpPick &&
    (!Number.isInteger(index) || index < 0 || index > highestIndex)
  ) {
    throw new RangeError(`Invalid choice index: ${index}`);
  }
  run.chooseUpgrade(index);
}

/** Rerolls the open level-up's cards. Error unless a level-up is open; false when none is left. */
export function rerollUpgrades(run: GameScene): boolean {
  return run.rerollUpgrades();
}

/**
 * Banishes the entry on card `index` of the open level-up. Error unless a level-up is open;
 * RangeError unless an integer in 0..3 (nothing changes); false for index 3, a Heal card or when
 * no banish is left.
 */
export function banishUpgrade(run: GameScene, index: number): boolean {
  if (run.pauseState.reason !== 'levelUp') throw new Error('No level-up is open');
  if (!Number.isInteger(index) || index < 0 || index > 3) {
    throw new RangeError(`Invalid choice index: ${index}`);
  }
  return run.banishUpgrade(index);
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

/** Drops a pickup or a chest through the real drop path. RangeError for an unknown kind, TypeError for a bad position. */
export function dropPickup(run: GameScene, kind: string, x: number, y: number): void {
  if (!isFloorItemKind(kind)) throw new RangeError(`Unknown pickup kind: ${String(kind)}`);
  if (!(Number.isFinite(x) && Number.isFinite(y))) {
    throw new TypeError(`Invalid pickup position: ${String(x)}, ${String(y)}`);
  }
  requireRunNotEnded(run, 'dropPickup');
  run.pickups.drop(kind, x, y);
}

/** True for a pickup kind or 'chest'. */
function isFloorItemKind(kind: unknown): kind is FloorItemKind {
  return kind === 'chest' || (typeof kind === 'string' && Object.hasOwn(PICKUPS, kind));
}

/**
 * Spawns up to `count` enemies of `type` at `at`, or on the ring without it. Returns how many
 * spawned (the pool may be full). TypeError for an unknown type or a bad position, RangeError for
 * a bad count, TypeError for an unknown option or a bad hp.
 */
export function spawn(
  run: GameScene,
  type: string,
  count: number,
  at?: { x: number; y: number },
  options: SpawnOptions = {},
): number {
  if (!isEnemyId(type)) throw new TypeError(`Unknown enemy type: ${type}`);
  if (!Number.isInteger(count) || count < 0) throw new RangeError(`Invalid count: ${count}`);
  if (at !== undefined && !(Number.isFinite(at.x) && Number.isFinite(at.y))) {
    throw new TypeError(`Invalid spawn position: ${String(at.x)}, ${String(at.y)}`);
  }
  if (typeof options !== 'object' || options === null || Array.isArray(options)) {
    throw new TypeError(`Invalid spawn options: ${String(options)}`);
  }
  for (const key of Object.keys(options)) {
    if (key !== 'hp') throw new TypeError(`Unknown spawn option: ${key}`);
  }
  const hp = options.hp;
  if (hp !== undefined && !(typeof hp === 'number' && Number.isFinite(hp) && hp > 0)) {
    throw new TypeError(`Invalid spawn hp: ${String(hp)}`);
  }
  requireRunNotEnded(run, 'spawn');
  let spawned = 0;
  for (let i = 0; i < count; i++) {
    const enemy = at
      ? run.enemies.spawnAt(type, at.x, at.y, hp)
      : run.enemies.spawnOnRing(type, hp);
    if (enemy === null) break;
    spawned++;
  }
  return spawned;
}

/**
 * Applies a status to one enemy (an `enemyList` index), every regular enemy or the boss, through
 * the same path as skills. Returns how many enemies it took effect on. TypeError for an unknown
 * status or target type, options that are not a plain object, an unknown option key or an option
 * the status does not use, RangeError for a missing enemy or
 * boss or a value out of range.
 */
export function applyStatus(
  run: GameScene,
  target: StatusHookTarget,
  status: string,
  options: StatusOptions = {},
): number {
  if (!isStatusId(status)) throw new TypeError(`Unknown status: ${String(status)}`);
  const def = STATUS_TUNING.defs[status];
  const strengthOption = STRENGTH_OPTION[status];
  if (typeof options !== 'object' || options === null || Array.isArray(options)) {
    throw new TypeError(`Invalid status options: ${String(options)}`);
  }
  for (const key of Object.keys(options)) {
    if (!(ALL_OPTION_NAMES as readonly string[]).includes(key)) {
      throw new TypeError(`Unknown status option: ${key}`);
    }
  }
  for (const name of ALL_OPTION_NAMES) {
    if (options[name] === undefined) continue;
    if (!optionApplies(name, status, strengthOption))
      throw new TypeError(`Option ${name} does not apply to ${status}`);
  }
  const durationMs = options.durationMs ?? def.defaultDurationMs;
  if (def.usesDuration && !(Number.isInteger(durationMs) && durationMs > 0)) {
    throw new RangeError(`Invalid duration: ${durationMs}`);
  }
  const strength =
    (strengthOption === undefined ? undefined : options[strengthOption]) ?? def.defaultStrength;
  if (
    def.usesStrength &&
    !(Number.isFinite(strength) && strength > 0 && strength <= def.maxStrength)
  ) {
    throw new RangeError(`Invalid ${strengthOption}: ${strength}`);
  }
  const sourceX = options.sourceX ?? run.player.x;
  const sourceY = options.sourceY ?? run.player.y;
  if (!(Number.isFinite(sourceX) && Number.isFinite(sourceY))) {
    throw new RangeError(`Invalid knockback source: ${sourceX}, ${sourceY}`);
  }
  requireRunNotEnded(run, 'applyStatus');

  const enemies: Enemy[] = [];
  if (target === 'boss') {
    if (!run.enemies.bossAlive()) throw new RangeError('No boss is alive');
    enemies.push(run.enemies.boss);
  } else if (target === 'all') {
    for (let enemy = run.enemies.activeRegularAt(0); enemy !== null;) {
      enemies.push(enemy);
      enemy = run.enemies.activeRegularAt(enemies.length);
    }
  } else if (typeof target === 'number') {
    const enemy = Number.isInteger(target) ? run.enemies.activeRegularAt(target) : null;
    if (enemy === null) throw new RangeError(`No enemy at index ${target}`);
    enemies.push(enemy);
  } else {
    throw new TypeError(`Invalid status target: ${String(target)}`);
  }

  const application: StatusApplication = { durationMs, strength, sourceX, sourceY };
  let applied = 0;
  for (const enemy of enemies) {
    if (run.applyStatus(enemy, status, application) === 'applied') applied++;
  }
  return applied;
}

/** True when the status uses the option: duration, a strength-like value, or the knockback source. */
function optionApplies(
  name: (typeof ALL_OPTION_NAMES)[number],
  status: StatusId,
  strengthOption: string | undefined,
): boolean {
  if (name === 'durationMs') return STATUS_TUNING.defs[status].usesDuration;
  if (name === 'sourceX' || name === 'sourceY') return status === 'knockback';
  return name === strengthOption;
}

/** True if `id` is one of the six stat ids. */
function isStatId(id: unknown): id is StatId {
  return typeof id === 'string' && (STAT_IDS as readonly string[]).includes(id);
}

/**
 * Spends a stat point as the overlay button does. RangeError for an unknown id; Error unless a
 * level-up is open; false when unaffordable or the class has no stats.
 */
export function spendStat(run: GameScene, id: string): boolean {
  if (!isStatId(id)) throw new RangeError(`Unknown stat id: ${String(id)}`);
  return run.spendStat(id);
}

/**
 * Replaces the run's base stats (null = the class's own). RangeError unless six integers in
 * 1..99 (nothing changes). Ignored, and not remembered, for a class without stats.
 */
export function setStats(run: GameScene, values: StatValues | null): void {
  if (values !== null) {
    const valid =
      typeof values === 'object' &&
      STAT_IDS.every(
        (id) => Number.isInteger(values[id]) && values[id] >= 1 && values[id] <= STAT_COST.maxValue,
      );
    if (!valid) throw new RangeError(`Invalid stats: ${JSON.stringify(values)}`);
  }
  if (!run.stats.enabled) return;
  setStatsOverride(values === null ? null : { ...values });
  run.applyStatsOverride();
}
