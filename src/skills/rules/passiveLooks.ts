/** Aura Blade tint of the sword hit looks: pale blue. */
const AURA_BLADE_TINT = 0x9fd8ff;
/** Enchant Blade tint of the spear hit looks: violet. */
const ENCHANT_BLADE_TINT = 0xb48cff;

/** Which hit-look passives the player owns right now. Mutated in place by the loadout refresh. */
export interface HitLookFlags {
  auraBlade: boolean;
  enchantBlade: boolean;
}

/** Tint of a sword hit look: Aura Blade's pale blue when owned, else the look's `normal` tint. */
export function swordLookTint(normal: number, flags: HitLookFlags): number {
  return flags.auraBlade ? AURA_BLADE_TINT : normal;
}

/** Tint of a spear hit look: Enchant Blade's violet when owned, else the look's `normal` tint. */
export function spearLookTint(normal: number, flags: HitLookFlags): number {
  return flags.enchantBlade ? ENCHANT_BLADE_TINT : normal;
}

/** Position in a sine cycle of `periodMs`, as 0..1 (0 at the start of a period, peak at 0.5). */
function pulse01(nowMs: number, periodMs: number): number {
  return (1 - Math.cos((nowMs / periodMs) * 2 * Math.PI)) / 2;
}

/** Scale of the Spear Dynamo ring at `nowMs`: a slow pulse between `minScale` and `maxScale`. */
export function dynamoRingScale(
  nowMs: number,
  periodMs: number,
  minScale: number,
  maxScale: number,
): number {
  return minScale + (maxScale - minScale) * pulse01(nowMs, periodMs);
}

/** Alpha of the Tension Relax glow at `nowMs`: a pulse between half of `maxAlpha` and `maxAlpha`. */
export function relaxGlowAlpha(nowMs: number, periodMs: number, maxAlpha: number): number {
  return maxAlpha * (0.5 + 0.5 * pulse01(nowMs, periodMs));
}
