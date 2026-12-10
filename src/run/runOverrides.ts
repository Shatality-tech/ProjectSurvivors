import type { SkillId } from '../data/skills';
import type { Vec2 } from '../shared/vec2';
import type { StatValues } from '../progression/rules/stats';

/**
 * Run overrides: switches that tests (and the bench) flip through `window.__test`. Game code
 * reads them as plain state, so there is no `if (test)` branch anywhere. Every switch keeps its
 * value across scene restarts, for the whole page load.
 */

let invincible = false;
let spawningEnabled = true;
let skillsEnabled = true;
const skillEnabledById: Record<SkillId, boolean> = {
  fireBolt: true,
  sight: true,
  magnumBreak: true,
  bash: true,
  provoke: true,
  endure: true,
  pierce: true,
  sonicWave: true,
  bowlingBash: true,
  brandishSpear: true,
  spearBoomerang: true,
  counterAttack: true,
  clashingSpiral: true,
  hundredSpears: true,
  phantomThrust: true,
  ignitionBreak: true,
  frenzy: true,
  deathBound: true,
  dragonBreath: true,
  windCutter: true,
  stormBlast: true,
};
let pickupEnabled = true;
let upgradePool: ReadonlySet<string> | null = null;
let statsOverride: StatValues | null = null;
let bossSkillIds: readonly string[] | null = null;
const moveOverride: Vec2 = { x: 0, y: 0 };

/** While on, the player takes no damage. Off by default. */
export function setInvincible(on: boolean): void {
  invincible = on;
}

export function isInvincible(): boolean {
  return invincible;
}

/** While off, the Spawner creates no regular enemies (the boss still comes). On by default. */
export function setSpawningEnabled(on: boolean): void {
  spawningEnabled = on;
}

export function isSpawningEnabled(): boolean {
  return spawningEnabled;
}

/** The global skills switch. On by default. */
export function setSkillsEnabled(on: boolean): void {
  skillsEnabled = on;
}

export function areSkillsEnabled(): boolean {
  return skillsEnabled;
}

/** One skill's own switch. On by default. */
export function setSkillEnabled(id: SkillId, on: boolean): void {
  skillEnabledById[id] = on;
}

/** Skill `id`'s own switch, ignoring the global one (lets the bench save and restore it). */
export function isSkillFlagOn(id: SkillId): boolean {
  return skillEnabledById[id];
}

/** True if skill `id` may act: the global switch AND its own. The only check skills use. */
export function isSkillEnabled(id: SkillId): boolean {
  return skillsEnabled && skillEnabledById[id];
}

/** While off, gems neither fly to the player nor get collected. On by default. */
export function setPickupEnabled(on: boolean): void {
  pickupEnabled = on;
}

export function isPickupEnabled(): boolean {
  return pickupEnabled;
}

/**
 * Restricts which catalog entries level-ups may offer, from the next roll. null = the full
 * catalog; an empty list leaves only Heal cards.
 */
export function setUpgradePool(ids: readonly string[] | null): void {
  upgradePool = ids === null ? null : new Set(ids);
}

/** The allowed upgrade ids, or null for the full catalog. */
export function getUpgradePool(): ReadonlySet<string> | null {
  return upgradePool;
}

/**
 * Replaces the class base stats for the run (and every restart); null = the class's own. Ignored
 * by a class without stats. Values are validated by the caller.
 */
export function setStatsOverride(values: StatValues | null): void {
  statsOverride = values;
}

/** The stat values that replace the class base stats, or null. */
export function getStatsOverride(): StatValues | null {
  return statsOverride;
}

/**
 * Restricts which boss skills may be chosen, from the next choice: only the listed skill ids. null =
 * every skill; an empty list = none. Kept across restarts.
 */
export function setBossSkillIds(ids: readonly string[] | null): void {
  bossSkillIds = ids;
}

/** The allowed boss skill ids, or null for all. The same array object until the next set (callers compare by reference). */
export function getBossSkillIds(): readonly string[] | null {
  return bossSkillIds;
}

/** Overrides keyboard movement with direction (x, y); (0, 0) clears it. TypeError unless finite. */
export function setMoveOverride(x: number, y: number): void {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new TypeError(`Invalid move vector: ${x}, ${y}`);
  }
  moveOverride.x = x;
  moveOverride.y = y;
}

/** The live override vector (no allocation). */
export function getMoveOverride(): Readonly<Vec2> {
  return moveOverride;
}
