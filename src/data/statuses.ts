import type { Element } from '../skills/rules/skillTypes';
import type {
  BossResistance,
  StatusDef,
  StatusId,
  StatusTuning,
} from '../enemies/rules/statusTypes';

const FULL: BossResistance = { immune: false, durationScale: 1, strengthScale: 1 };
const IMMUNE: BossResistance = { immune: true, durationScale: 1, strengthScale: 1 };
const HALF_DURATION: BossResistance = { immune: false, durationScale: 0.5, strengthScale: 1 };
const HALF_EFFECT: BossResistance = { immune: false, durationScale: 1, strengthScale: 0.5 };
const QUARTER_DISTANCE: BossResistance = { immune: false, durationScale: 1, strengthScale: 0.25 };

const DEFS: Record<StatusId, StatusDef> = {
  // Strength is the push distance in px; no duration (the push time is `knockbackPushMs`).
  knockback: {
    breakPower: 5,
    boss: QUARTER_DISTANCE,
    usesDuration: false,
    usesStrength: true,
    maxStrength: 500,
    defaultDurationMs: 0,
    defaultStrength: 40,
  },
  slow: strongStatus(10, HALF_DURATION, 2000, 0.9, 0.3),
  root: timedStatus(15, IMMUNE, 2000),
  freeze: timedStatus(25, IMMUNE, 2000),
  stun: timedStatus(20, HALF_DURATION, 1000),
  poison: strongStatus(5, FULL, 3000, 1000, 2),
  burn: strongStatus(5, FULL, 3000, 1000, 2),
  blind: timedStatus(15, IMMUNE, 3000),
  vulnerable: strongStatus(10, FULL, 3000, 1, 0.2),
  weakened: strongStatus(10, HALF_EFFECT, 3000, 1, 0.3),
  sleep: timedStatus(25, IMMUNE, 3000),
};

/** Status numbers from docs/design-numbers.md section 12. */
export const STATUS_TUNING: StatusTuning = {
  defs: DEFS,
  knockbackPushMs: 150,
  tickIntervalMs: 500,
  freezeHits: 3,
  blindSpeedFactor: 0.5,
};

/** Element of each damage-over-time status; its tick numbers take that element's colour. */
export const TICK_ELEMENTS: Readonly<Record<'poison' | 'burn', Element>> = {
  poison: 'poison',
  burn: 'fire',
};

/** A status that only needs a duration (no strength). */
function timedStatus(
  breakPower: number,
  boss: BossResistance,
  defaultDurationMs: number,
): StatusDef {
  return {
    breakPower,
    boss,
    usesDuration: true,
    usesStrength: false,
    maxStrength: 0,
    defaultDurationMs,
    defaultStrength: 0,
  };
}

/** A status with a duration and a strength. */
function strongStatus(
  breakPower: number,
  boss: BossResistance,
  defaultDurationMs: number,
  maxStrength: number,
  defaultStrength: number,
): StatusDef {
  return {
    breakPower,
    boss,
    usesDuration: true,
    usesStrength: true,
    maxStrength,
    defaultDurationMs,
    defaultStrength,
  };
}
