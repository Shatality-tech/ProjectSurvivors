/**
 * Resolved stats of a weapon at one level. damage per hit, cooldownMs in ms, count = projectiles per
 * shot, pierce = enemies one projectile hits before it is released, speed in px/s, range in px of travel.
 */
export interface WeaponStats {
  readonly damage: number;
  readonly cooldownMs: number;
  readonly count: number;
  readonly pierce: number;
  readonly speed: number;
  readonly range: number;
}

/** What one level adds on top of the previous one. cooldownPercent -20 means a 20% shorter cooldown. */
export interface WeaponUpgrade {
  readonly damageAdd?: number;
  readonly countAdd?: number;
  readonly pierceAdd?: number;
  readonly cooldownPercent?: number;
  /** px added to range (Bolt travel, Orbit radius, Pulse radius). */
  readonly rangeAdd?: number;
  /** Speed change in percent: +25 = 25% faster (Orbit turn speed). */
  readonly speedPercent?: number;
}

/** Nouns used in card text for one weapon (the thing `countAdd`, `rangeAdd` and `speedPercent` change). */
export interface UpgradeLabels {
  readonly count: string;
  readonly range: string;
  readonly speed: string;
}

const DEFAULT_LABELS: UpgradeLabels = { count: 'bolt', range: 'range', speed: 'speed' };

/**
 * Stats at `level`: 1 = base; level n applies upgrades[0..n-2] in order. Returns a new object
 * (call at level-up, not per frame). RangeError unless level is an integer in [1, upgrades.length + 1].
 */
export function weaponStatsAt(
  base: WeaponStats,
  upgrades: readonly WeaponUpgrade[],
  level: number,
): WeaponStats {
  if (!Number.isInteger(level) || level < 1 || level > upgrades.length + 1) {
    throw new RangeError(`Invalid weapon level: ${level}`);
  }
  let damage = base.damage;
  let cooldownMs = base.cooldownMs;
  let count = base.count;
  let pierce = base.pierce;
  let speed = base.speed;
  let range = base.range;
  for (let i = 0; i < level - 1; i++) {
    const upgrade = upgrades[i]!;
    damage += upgrade.damageAdd ?? 0;
    count += upgrade.countAdd ?? 0;
    pierce += upgrade.pierceAdd ?? 0;
    cooldownMs = (cooldownMs * (100 + (upgrade.cooldownPercent ?? 0))) / 100;
    range += upgrade.rangeAdd ?? 0;
    speed = (speed * (100 + (upgrade.speedPercent ?? 0))) / 100;
  }
  return { damage, cooldownMs, count, pierce, speed, range };
}

/** "+5" for positive values, "-5" for negative ones. */
function signed(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}

/**
 * Card text for one level step, parts in the order count, range, damage, pierce, cooldown, speed,
 * e.g. "+1 bolt", "+5 damage", "-20% cooldown", "+20 px radius, +25% turn speed".
 */
export function describeWeaponUpgrade(
  upgrade: WeaponUpgrade,
  labels: UpgradeLabels = DEFAULT_LABELS,
): string {
  const parts: string[] = [];
  if (upgrade.countAdd) parts.push(`+${upgrade.countAdd} ${labels.count}`);
  if (upgrade.rangeAdd) parts.push(`${signed(upgrade.rangeAdd)} px ${labels.range}`);
  if (upgrade.damageAdd) parts.push(`+${upgrade.damageAdd} damage`);
  if (upgrade.pierceAdd) parts.push(`+${upgrade.pierceAdd} pierce`);
  if (upgrade.cooldownPercent) parts.push(`${upgrade.cooldownPercent}% cooldown`);
  if (upgrade.speedPercent) parts.push(`${signed(upgrade.speedPercent)}% ${labels.speed}`);
  return parts.join(', ');
}
