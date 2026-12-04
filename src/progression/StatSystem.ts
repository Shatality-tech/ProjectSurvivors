import type { CharacterDef } from '../data/characters';
import { STAT_COST, STAT_PER_POINT, STAT_STEP } from '../data/stats';
import {
  NO_STAT_EFFECTS,
  StatSheet,
  statEffects,
  type StatEffects,
  type StatId,
  type StatValues,
} from './rules/stats';
import { XpGain } from './rules/xpGain';

/**
 * The run's stats: values, banked points, the effects they give and INT's XP gain. A class
 * without base stats (`baseStats === null`) gets a disabled system: no points, every raise
 * refused and `NO_STAT_EFFECTS`, so its run is unchanged. No RNG, no pools.
 */
export class StatSystem {
  /** Converts gem XP with INT's bonus. Its bonus follows the stats; always present, 0 when disabled. */
  readonly xpGain = new XpGain();

  private readonly sheet: StatSheet | null;
  private currentEffects: StatEffects = NO_STAT_EFFECTS;
  private changeListener: ((effects: StatEffects) => void) | null = null;

  /**
   * `override` replaces the class's base stats for this run (the test hook); it is ignored for a
   * class without stats.
   */
  constructor(
    private readonly character: CharacterDef,
    override: StatValues | null,
  ) {
    const base = override ?? character.baseStats;
    this.sheet =
      character.baseStats === null || base === null ? null : new StatSheet(base, STAT_COST);
    this.recompute();
  }

  /** True if the class has stats (points, row and effects). */
  get enabled(): boolean {
    return this.sheet !== null;
  }

  /** Current values; the class's base values are never read when disabled, so this is null then. */
  get values(): StatValues | null {
    return this.sheet === null ? null : this.sheet.values;
  }

  /** Banked, unspent points (0 when disabled). */
  get points(): number {
    return this.sheet === null ? 0 : this.sheet.points;
  }

  /** Effects of the current values (`NO_STAT_EFFECTS` when disabled). */
  get effects(): StatEffects {
    return this.currentEffects;
  }

  /** Cost of the next raise of `id`, null at 99 or when disabled. */
  nextCost(id: StatId): number | null {
    return this.sheet === null ? null : this.sheet.nextCost(id);
  }

  /** Banks one point per level gained. A no-op when disabled. RangeError for a bad count. */
  bank(levels: number): void {
    if (this.sheet !== null) this.sheet.bank(levels);
  }

  /** Raises `id` if affordable and applies the effects. False (nothing changes) when refused or disabled. */
  raise(id: StatId): boolean {
    if (this.sheet === null || !this.sheet.raise(id)) return false;
    this.recompute();
    return true;
  }

  /**
   * Test override: replaces the values (null = the class's own base values), keeps the points and
   * applies the effects at once. A no-op when disabled.
   */
  setBaseOverride(values: StatValues | null): void {
    if (this.sheet === null) return;
    this.sheet.setValues(values ?? this.character.baseStats!);
    this.recompute();
  }

  /** Calls `listener` with the new effects after every change (raise or override). One listener. */
  onChange(listener: (effects: StatEffects) => void): void {
    this.changeListener = listener;
  }

  /** Recomputes the effects from the values, feeds the XP gain and tells the listener. */
  private recompute(): void {
    if (this.sheet === null) return;
    this.currentEffects = statEffects(
      this.sheet.values,
      STAT_PER_POINT,
      this.character.statBonus,
      STAT_STEP,
    );
    this.xpGain.setBonus(this.currentEffects.xpGainBonus);
    this.changeListener?.(this.currentEffects);
  }
}
