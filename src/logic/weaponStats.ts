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
}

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
  for (let i = 0; i < level - 1; i++) {
    const upgrade = upgrades[i]!;
    damage += upgrade.damageAdd ?? 0;
    count += upgrade.countAdd ?? 0;
    pierce += upgrade.pierceAdd ?? 0;
    cooldownMs = (cooldownMs * (100 + (upgrade.cooldownPercent ?? 0))) / 100;
  }
  return { damage, cooldownMs, count, pierce, speed: base.speed, range: base.range };
}

/** Card text for one level step, e.g. "+1 bolt", "+5 damage", "-20% cooldown", "+1 bolt, +1 pierce". */
export function describeWeaponUpgrade(upgrade: WeaponUpgrade): string {
  const parts: string[] = [];
  if (upgrade.countAdd) parts.push(`+${upgrade.countAdd} bolt`);
  if (upgrade.damageAdd) parts.push(`+${upgrade.damageAdd} damage`);
  if (upgrade.pierceAdd) parts.push(`+${upgrade.pierceAdd} pierce`);
  if (upgrade.cooldownPercent) parts.push(`${upgrade.cooldownPercent}% cooldown`);
  return parts.join(', ');
}
