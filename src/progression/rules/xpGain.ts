/**
 * INT's XP bonus with integer maths: XP stays an integer and the fraction carries to the next
 * gem. The bonus is held as a whole percent: total = amount * (100 + percent) + remainder;
 * gained = floor(total / 100); remainder = total % 100. Applying it to a frame's summed gem XP
 * gives exactly the same total and remainder as applying it gem by gem.
 */
export class XpGain {
  private bonusPercent = 0;
  private remainder = 0;

  /** Sets the bonus as a fraction (0.02 = +2 %); rounded to a whole percent. The carry is kept. */
  setBonus(fraction: number): void {
    this.bonusPercent = Math.round(fraction * 100);
  }

  /** XP gained for `amount` base XP (integer >= 0). No allocation. */
  apply(amount: number): number {
    const total = amount * (100 + this.bonusPercent) + this.remainder;
    const gained = Math.floor(total / 100);
    this.remainder = total - gained * 100;
    return gained;
  }

  /** Clears the carry. */
  reset(): void {
    this.remainder = 0;
  }
}
