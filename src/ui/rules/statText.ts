import type { StatEffects, StatId, StatStepTable } from '../../progression/rules/stats';

/** A number with at most one decimal and no trailing `.0` (6 not 6.0, 1.5 stays 1.5). */
function trimmed(value: number): string {
  return String(Math.round(value * 10) / 10);
}

/** A fraction as a percent text: 0.015 gives `1.5`. */
function percent(fraction: number): string {
  return trimmed(fraction * 100);
}

/** Overlay button label: the upper-case id and the value (`STR 5`). */
export function formatStatLabel(id: StatId, value: number): string {
  return `${id.toUpperCase()} ${value}`;
}

/** Overlay button cost line: `+1`, `+2` or `+3`. */
export function formatStatCost(cost: number): string {
  return `+${cost}`;
}

/** The banked points line. */
export function formatPoints(points: number): string {
  return `Points: ${points}`;
}

/**
 * One pause-view line: the label, two spaces and the stat's current totals (`STR 7  +9% damage,
 * +18% physical, +12% knockback, +12% melee area`). Class-only parts (physical damage, melee area,
 * hit damage cut) appear only when non-zero; the shared parts always show, even at +0. With the
 * step table, a stat that reached a step (10, 20, ...) ends with ` · ★ ` and the steps' total of
 * its main effect (`· ★ +4% damage`).
 */
export function formatStatEffectLine(
  id: StatId,
  value: number,
  effects: StatEffects,
  step?: StatStepTable,
): string {
  const line = `${formatStatLabel(id, value)}  ${effectParts(id, effects).join(', ')}`;
  const stepPart = step === undefined ? null : stepText(id, effects.steps[id], step);
  return stepPart === null ? line : `${line} · ★ ${stepPart}`;
}

/** The steps' total of a stat's main effect (`+4% damage`), or null when it has no step yet. */
function stepText(id: StatId, steps: number, step: StatStepTable): string | null {
  if (steps <= 0) return null;
  const total = step[id] * steps;
  switch (id) {
    case 'str':
      return `+${percent(total)}% damage`;
    case 'agi':
      return `+${percent(total)}% speed`;
    case 'vit':
      return `+${trimmed(total)} HP`;
    case 'int':
      return `+${percent(total)}% XP`;
    case 'dex':
      return `-${percent(total)}% cooldowns`;
    case 'luk':
      return `+${percent(total)}% crit`;
  }
}

/** The comma-separated parts of a stat's effect line, as a list. */
function effectParts(id: StatId, effects: StatEffects): string[] {
  switch (id) {
    case 'str': {
      const parts = [`+${percent(effects.damageBonus)}% damage`];
      if (effects.physicalDamageBonus > 0) {
        parts.push(`+${percent(effects.physicalDamageBonus)}% physical`);
      }
      parts.push(`+${percent(effects.knockbackBonus)}% knockback`);
      if (effects.meleeAreaBonus > 0) {
        parts.push(`+${percent(effects.meleeAreaBonus)}% melee area`);
      }
      return parts;
    }
    case 'agi':
      return [`+${percent(effects.moveSpeedBonus)}% speed`];
    case 'vit': {
      const parts = [`+${trimmed(effects.maxHpAdd)} HP`, `+${trimmed(effects.hpRegenAdd)} HP/s`];
      if (effects.contactDamageCut > 0) {
        parts.push(`-${trimmed(effects.contactDamageCut)} hit damage`);
      }
      return parts;
    }
    case 'int':
      return [
        `+${percent(effects.xpGainBonus)}% XP`,
        `+${percent(effects.statusDurationBonus)}% durations`,
      ];
    case 'dex':
      return [`-${percent(effects.cooldownReduction)}% cooldowns`];
    case 'luk':
      return [
        `+${percent(effects.pickupRadiusBonus)}% pickup`,
        `+${percent(effects.critChance)}% crit`,
      ];
  }
}
