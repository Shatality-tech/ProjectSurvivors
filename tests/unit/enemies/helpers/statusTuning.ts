import type {
  BossResistance,
  StatusApplication,
  StatusDef,
  StatusId,
  StatusTarget,
  StatusTuning,
} from '../../../../src/enemies/rules/statusTypes';

// Explicit numbers copied from docs/slices/14-enemy-statuses.md so the rules tests do not depend on data/.

const FULL: BossResistance = { immune: false, durationScale: 1, strengthScale: 1 };
const IMMUNE: BossResistance = { immune: true, durationScale: 1, strengthScale: 1 };
const HALF_DURATION: BossResistance = { immune: false, durationScale: 0.5, strengthScale: 1 };
const HALF_EFFECT: BossResistance = { immune: false, durationScale: 1, strengthScale: 0.5 };
const QUARTER_DISTANCE: BossResistance = { immune: false, durationScale: 1, strengthScale: 0.25 };

function def(
  breakPower: number,
  boss: BossResistance,
  options: {
    usesDuration?: boolean;
    usesStrength?: boolean;
    maxStrength?: number;
    defaultDurationMs?: number;
    defaultStrength?: number;
  },
): StatusDef {
  return {
    breakPower,
    boss,
    usesDuration: options.usesDuration ?? true,
    usesStrength: options.usesStrength ?? false,
    maxStrength: options.maxStrength ?? 0,
    defaultDurationMs: options.defaultDurationMs ?? 0,
    defaultStrength: options.defaultStrength ?? 0,
  };
}

/** The tuning the rules tests run against (spec table, slice 14). */
export function makeTuning(): StatusTuning {
  const defs: Record<StatusId, StatusDef> = {
    knockback: def(5, QUARTER_DISTANCE, {
      usesDuration: false,
      usesStrength: true,
      maxStrength: 500,
      defaultStrength: 40,
    }),
    slow: def(10, HALF_DURATION, {
      usesStrength: true,
      maxStrength: 0.9,
      defaultDurationMs: 2000,
      defaultStrength: 0.3,
    }),
    root: def(15, IMMUNE, { defaultDurationMs: 2000 }),
    freeze: def(25, IMMUNE, { defaultDurationMs: 2000 }),
    stun: def(20, HALF_DURATION, { defaultDurationMs: 1000 }),
    poison: def(5, FULL, {
      usesStrength: true,
      maxStrength: 1000,
      defaultDurationMs: 3000,
      defaultStrength: 2,
    }),
    burn: def(5, FULL, {
      usesStrength: true,
      maxStrength: 1000,
      defaultDurationMs: 3000,
      defaultStrength: 2,
    }),
    blind: def(15, IMMUNE, { defaultDurationMs: 3000 }),
    vulnerable: def(10, FULL, {
      usesStrength: true,
      maxStrength: 1,
      defaultDurationMs: 3000,
      defaultStrength: 0.2,
    }),
    weakened: def(10, HALF_EFFECT, {
      usesStrength: true,
      maxStrength: 1,
      defaultDurationMs: 3000,
      defaultStrength: 0.3,
    }),
    sleep: def(25, IMMUNE, { defaultDurationMs: 3000 }),
  };
  return { defs, knockbackPushMs: 150, tickIntervalMs: 500, freezeHits: 3, blindSpeedFactor: 0.5 };
}

/** A caller-style application (fresh object per call is fine in tests). */
export function application(
  durationMs: number,
  strength = 0,
  sourceX = 0,
  sourceY = 0,
): StatusApplication {
  return { durationMs, strength, sourceX, sourceY };
}

/** A regular (non-boss) enemy at (x, y), player at the origin, life id 0 unless given. */
export function target(
  x = 100,
  y = 0,
  options: { isBoss?: boolean; lifeId?: number; playerX?: number; playerY?: number } = {},
): StatusTarget {
  return {
    x,
    y,
    playerX: options.playerX ?? 0,
    playerY: options.playerY ?? 0,
    isBoss: options.isBoss ?? false,
    lifeId: options.lifeId ?? 0,
  };
}
