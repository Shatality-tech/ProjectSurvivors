import { describe, expect, it } from 'vitest';
import {
  formatPoints,
  formatStatCost,
  formatStatEffectLine,
  formatStatLabel,
} from '../../../src/ui/rules/statText';
import { statEffects, type StatValues } from '../../../src/progression/rules/stats';
import {
  KNIGHT_BASE_STATS,
  KNIGHT_STAT_BONUS,
  NO_CLASS_BONUS,
  STAT_PER_POINT,
  STAT_STEP,
} from '../../../src/data/stats';

// Slice 43 AC-2 (overlay row texts) and AC-6 (pause effect lines).

const knight = (values: StatValues) =>
  statEffects(values, STAT_PER_POINT, KNIGHT_STAT_BONUS, STAT_STEP);

describe('AC-2: overlay row texts', () => {
  it('AC-2: label is the upper-case id and the value', () => {
    expect(formatStatLabel('str', 5)).toBe('STR 5');
    expect(formatStatLabel('agi', 2)).toBe('AGI 2');
    expect(formatStatLabel('vit', 10)).toBe('VIT 10');
    expect(formatStatLabel('int', 1)).toBe('INT 1');
    expect(formatStatLabel('dex', 99)).toBe('DEX 99');
    expect(formatStatLabel('luk', 1)).toBe('LUK 1');
  });

  it('AC-2: cost is +1, +2 or +3', () => {
    expect(formatStatCost(1)).toBe('+1');
    expect(formatStatCost(2)).toBe('+2');
    expect(formatStatCost(3)).toBe('+3');
  });

  it('AC-2: points text', () => {
    expect(formatPoints(0)).toBe('Points: 0');
    expect(formatPoints(2)).toBe('Points: 2');
  });
});

describe('AC-6: formatStatEffectLine', () => {
  it('AC-6: STR 7 on the Knight: +9% damage, +18% physical, +12% knockback, +12% melee area', () => {
    const values: StatValues = { ...KNIGHT_BASE_STATS, str: 7 };
    // The pause line shows the two parts as the player reads them: all-skill 9 %, physical 18 %
    // (STR 7 = 6 effective points: 1.5 % x 6 and 3 % x 6).
    expect(formatStatEffectLine('str', 7, knight(values))).toBe(
      'STR 7  +9% damage, +18% physical, +12% knockback, +12% melee area',
    );
  });

  it('AC-6: STR on a class without the Knight bonus shows damage and knockback only', () => {
    const values: StatValues = { ...KNIGHT_BASE_STATS, str: 7 };
    const effects = statEffects(values, STAT_PER_POINT, NO_CLASS_BONUS, STAT_STEP);
    const line = formatStatEffectLine('str', 7, effects);
    expect(line).toBe('STR 7  +9% damage, +12% knockback');
    expect(line).not.toContain('physical');
    expect(line).not.toContain('melee area');
  });

  it('AC-6: AGI 3 gives +3% speed', () => {
    const values: StatValues = { ...KNIGHT_BASE_STATS, agi: 3 };
    expect(formatStatEffectLine('agi', 3, knight(values))).toBe('AGI 3  +3% speed');
  });

  it('AC-6: Knight VIT 5 gives +24 HP, +0.4 HP/s, -1.2 hit damage', () => {
    expect(formatStatEffectLine('vit', 5, knight(KNIGHT_BASE_STATS))).toBe(
      'VIT 5  +24 HP, +0.4 HP/s, -1.2 hit damage',
    );
  });

  it('AC-6: VIT on a class without the contact cut omits the hit damage part', () => {
    const effects = statEffects(KNIGHT_BASE_STATS, STAT_PER_POINT, NO_CLASS_BONUS, STAT_STEP);
    expect(formatStatEffectLine('vit', 5, effects)).toBe('VIT 5  +24 HP, +0.4 HP/s');
  });

  it('AC-6: INT 1 gives +0% XP, +0% durations (zero is still shown)', () => {
    expect(formatStatEffectLine('int', 1, knight(KNIGHT_BASE_STATS))).toBe(
      'INT 1  +0% XP, +0% durations',
    );
  });

  it('AC-6: INT 6 gives +10% XP', () => {
    const values: StatValues = { ...KNIGHT_BASE_STATS, int: 6 };
    expect(formatStatEffectLine('int', 6, knight(values))).toBe('INT 6  +10% XP, +10% durations');
  });

  it('AC-6: DEX 2 gives -1.5% cooldowns (one decimal when needed, no trailing .0)', () => {
    expect(formatStatEffectLine('dex', 2, knight(KNIGHT_BASE_STATS))).toBe(
      'DEX 2  -1.5% cooldowns',
    );
    const values: StatValues = { ...KNIGHT_BASE_STATS, dex: 5 };
    expect(formatStatEffectLine('dex', 5, knight(values))).toBe('DEX 5  -6% cooldowns');
  });

  it('AC-6: LUK 1 gives +0% pickup, +0% crit; LUK 3 gives +10% pickup, +2% crit', () => {
    expect(formatStatEffectLine('luk', 1, knight(KNIGHT_BASE_STATS))).toBe(
      'LUK 1  +0% pickup, +0% crit',
    );
    const values: StatValues = { ...KNIGHT_BASE_STATS, luk: 3 };
    expect(formatStatEffectLine('luk', 3, knight(values))).toBe('LUK 3  +10% pickup, +2% crit');
  });
});

// Slice 43b amendment 8: `{ID} {value}  {parts}`, then ` · ★ {step part}` when the stat has steps.
// The step amount needs the step table, so the formatter takes it as an optional 4th argument.
describe('AC-5: the step part of the pause line', () => {
  const line = (id: Parameters<typeof formatStatEffectLine>[0], value: number) => {
    const values: StatValues = { ...KNIGHT_BASE_STATS, [id]: value };
    return formatStatEffectLine(id, value, knight(values), STAT_STEP);
  };

  it('AC-5: STR 10 shows the step: starts with the label and ends with " · ★ +4% damage"', () => {
    const text = line('str', 10);
    expect(text.startsWith('STR 10  ')).toBe(true);
    expect(text.endsWith(' · ★ +4% damage')).toBe(true);
    expect(text).toContain('knockback');
  });

  it('AC-5: STR 9 has no step part', () => {
    expect(line('str', 9)).not.toContain('★');
  });

  it('AC-5: AGI 10 ends with "★ +4% speed", INT 10 with "★ +4% XP", LUK 10 with "★ +2% crit"', () => {
    expect(line('agi', 10).endsWith(' · ★ +4% speed')).toBe(true);
    expect(line('int', 10).endsWith(' · ★ +4% XP')).toBe(true);
    expect(line('luk', 10).endsWith(' · ★ +2% crit')).toBe(true);
  });

  it('AC-5: DEX 10 ends with "★ -4% cooldowns" and VIT 20 with "★ +40 HP" (two steps)', () => {
    expect(line('dex', 10).endsWith(' · ★ -4% cooldowns')).toBe(true);
    expect(line('vit', 20).endsWith(' · ★ +40 HP')).toBe(true);
  });

  it('AC-5: the step is not shown for stats below 10 (the Knight base lines have no star)', () => {
    for (const id of ['str', 'agi', 'vit', 'int', 'dex', 'luk'] as const) {
      expect(
        formatStatEffectLine(id, KNIGHT_BASE_STATS[id], knight(KNIGHT_BASE_STATS)),
      ).not.toContain('★');
    }
  });
});
