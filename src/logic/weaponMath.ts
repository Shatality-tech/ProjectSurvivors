function requireNonNegativeFinite(name: string, value: number): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`Invalid ${name}: ${value}`);
  }
}

/** base * (1 + bonus); bonus 0.5 = +50% (Might). RangeError if base < 0, bonus < 0, or either non-finite. */
export function scaledDamage(base: number, bonus: number): number {
  requireNonNegativeFinite('damage', base);
  requireNonNegativeFinite('damage bonus', bonus);
  return base * (1 + bonus);
}

/**
 * base * (1 - reduction); reduction 0.4 = 40% shorter (Haste). RangeError if base < 0 or non-finite,
 * or reduction < 0, >= 1 or non-finite.
 */
export function scaledCooldown(base: number, reduction: number): number {
  requireNonNegativeFinite('cooldown', base);
  if (!Number.isFinite(reduction) || reduction < 0 || reduction >= 1) {
    throw new RangeError(`Invalid cooldown reduction: ${reduction}`);
  }
  return base * (1 - reduction);
}

/** HP left after a hit, clamped at 0. RangeError if hp or amount is negative or non-finite. */
export function applyDamage(hp: number, amount: number): number {
  requireNonNegativeFinite('hp', hp);
  requireNonNegativeFinite('damage amount', amount);
  return Math.max(0, hp - amount);
}
