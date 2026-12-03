/**
 * The looks of the Knight's newer skill kinds (docs/design-numbers.md section 19). Times are
 * run-clock ms, sizes px, colours 24-bit RGB.
 */

/**
 * Brandish Spear's fan: a translucent wedge fading over `goneMs`, and the thrust streak that
 * sweeps from one edge of the cone to the other over `sweepMs`. The wedge texture is drawn once per
 * cone angle at `textureRadiusPx`, then scaled to the skill's range.
 */
export const CONE_LOOK = {
  sweepMs: 120,
  goneMs: 250,
  fanAlpha: 0.35,
  color: 0xdfe6ee,
  textureRadiusPx: 64,
} as const;

/**
 * How one cone skill's fan looks: the fan colour, the streak colour, how long the look lasts, and
 * whether the streak sweeps across the cone (`sweep`) or stays on its centre line and fades with
 * the fan. `spearLook` marks a plain spear streak that Enchant Blade tints.
 */
export interface ConeLookStyle {
  readonly color: number;
  readonly streakColor: number;
  readonly spearLook: boolean;
  readonly goneMs: number;
  readonly sweep: boolean;
}

/** The look of each cone skill by id; Brandish Spear is `CONE_LOOK`'s values. */
export const CONE_LOOKS: Readonly<Record<string, ConeLookStyle>> = {
  brandishSpear: {
    color: CONE_LOOK.color,
    streakColor: CONE_LOOK.color,
    spearLook: true,
    goneMs: CONE_LOOK.goneMs,
    sweep: true,
  },
  /** An orange-red fan with a bright core streak along its centre, fading by 400 ms. */
  dragonBreath: {
    color: 0xff4d1a,
    streakColor: 0xffe8a0,
    spearLook: false,
    goneMs: 400,
    sweep: false,
  },
};

/** The look of cone skill `skillId`; an unlisted cone looks like Brandish Spear. */
export function coneLookFor(skillId: string): ConeLookStyle {
  return CONE_LOOKS[skillId] ?? CONE_LOOKS.brandishSpear!;
}

/**
 * Spear Boomerang's flight: the spear's drawn length, its spin in degrees per second, the catch
 * radius around the player, the longest flight and the angle between the spears of a throw.
 */
export const BOUNCE_LOOK = {
  lengthPx: 50,
  spinDegPerSecond: 720,
  catchRadiusPx: 20,
  maxFlightMs: 5000,
  fanSpreadDeg: 20,
} as const;

/**
 * Bowling Bash's dust trail along a launch path (`widthScale` times the target's diameter wide,
 * `alpha` at the start, gone after `fadeMs`) and the orange motion streak that follows the
 * launched target while it flies (`streakLengthPx` long, `streakWidthScale` times its diameter).
 */
export const LAUNCH_TRAIL = {
  color: 0x8a6a45,
  alpha: 0.7,
  fadeMs: 250,
  widthScale: 1.2,
  streakColor: 0xffb060,
  streakAlpha: 0.85,
  streakLengthPx: 70,
  streakWidthScale: 0.9,
} as const;

/**
 * Counter Attack's flash: a white ring on the player (texture radius `ringRadiusPx`, stroke
 * `ringStrokePx`, full alpha at the start) growing from `ringStartScale` to `ringEndScale` over
 * `ringMs`, drawn above the strike flash, and a tinted starburst on the enemy (`burstScale` times
 * the strike flash texture) fading over `burstMs`.
 */
export const COUNTER_LOOK = {
  ringMs: 150,
  ringColor: 0xffffff,
  ringRadiusPx: 40,
  ringStrokePx: 4,
  ringDepth: 1.8,
  ringStartScale: 0.7,
  ringEndScale: 1.2,
  burstMs: 150,
  burstTint: 0xffe14d,
  burstScale: 1,
} as const;

/**
 * Bowling Bash's strike look: the Bash flash, slash and swing tinted and drawn `scale` times as
 * big. With no splash the flash is sized from `baseRadiusPx`, Bash's splash radius.
 */
export const BOWLING_STRIKE_LOOK = {
  tint: 0xffa040,
  scale: 1.3,
  baseRadiusPx: 30,
} as const;

/** The look of each launch strike by skill id: Bowling Bash's, and Storm Blast's mint tint of it. */
export const LAUNCH_STRIKE_LOOKS: Readonly<
  Record<string, { readonly tint: number; readonly scale: number; readonly baseRadiusPx: number }>
> = {
  bowlingBash: BOWLING_STRIKE_LOOK,
  stormBlast: {
    tint: 0xbff5d0,
    scale: BOWLING_STRIKE_LOOK.scale,
    baseRadiusPx: BOWLING_STRIKE_LOOK.baseRadiusPx,
  },
};

/**
 * Storm Blast's landing burst: a mint ring (the Counter Attack ring texture) that grows from the
 * nova start fraction to the blast radius over `ringMs` while fading out.
 */
export const LANDING_BURST_LOOK = {
  color: 0xbff5d0,
  ringMs: 250,
  depth: 0.65,
} as const;

/**
 * Clashing Spiral's drill: the jab streak (gold) spins `spinDeg` degrees over `spinMs` along the
 * line to the target and is gone by `goneMs`.
 */
export const DRILL_LOOK = {
  color: 0xffd34d,
  spinDeg: 720,
  spinMs: 150,
  goneMs: 250,
} as const;

/**
 * Hundred Spears' flurry: `streaks` jab streaks fanned `fanDeg` degrees apart, the k-th shown
 * `staggerMs` after the strike, each gone `streakMs` after it appears.
 */
export const FLURRY_LOOK = {
  streaks: 3,
  fanDeg: 15,
  staggerMs: 50,
  streakMs: 150,
} as const;

/**
 * Phantom Thrust's streak: pale violet, shooting out over `growMs` and shrinking back toward the
 * player over the following `shrinkMs`.
 */
export const PHANTOM_LOOK = {
  color: 0xc8a8ff,
  growMs: 100,
  shrinkMs: 150,
} as const;

/**
 * Death Bound's looks: a dark-violet ring (Counter Attack's ring texture, sized to the reflect
 * radius) around the player at `windowAlpha` while the reflect window is open, and a ring burst
 * that grows from `burstStartScale` of the reflect radius and fades over `burstMs` on each reflect.
 */
export const REFLECT_LOOK = {
  color: 0x7a3dd1,
  windowAlpha: 0.5,
  windowDepth: 0.7,
  burstMs: 300,
  burstStartScale: 0.3,
  burstDepth: 1.7,
} as const;
