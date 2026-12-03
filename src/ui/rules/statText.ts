import type { StatEffects, StatId } from '../../progression/rules/stats';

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
 * +18% physical`). Class-only parts (physical damage, hit damage cut) appear only when non-zero;
 * the shared parts always show, even at +0.
 */
export function formatStatEffectLine(id: StatId, value: number, effects: StatEffects): string {
  return `${formatStatLabel(id, value)}  ${effectParts(id, effects).join(', ')}`;
}

/** The comma-separated parts of a stat's effect line, as a list. */
function effectParts(id: StatId, effects: StatEffects): string[] {
  switch (id) {
    case 'str': {
      const parts = [`+${percent(effects.damageBonus)}% damage`];
      if (effects.physicalDamageBonus > 0) {
        parts.push(`+${percent(effects.physicalDamageBonus)}% physical`);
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
      return [`+${percent(effects.xpGainBonus)}% XP`];
    case 'dex':
      return [`-${percent(effects.cooldownReduction)}% cooldowns`];
    case 'luk':
      return [`+${percent(effects.pickupRadiusBonus)}% pickup`];
  }
}
