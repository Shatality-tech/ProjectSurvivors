import type { SkillTags } from './skillTypes';

/** Timings of the casting circle and the call-out (shaped like `CAST_LOOK` in the data). */
export interface CastLookTiming {
  readonly circleDurationMs: number;
  readonly circleStartScale: number;
  readonly circleStartAlpha: number;
  readonly callOutDurationMs: number;
  readonly callOutFadeStartMs: number;
  readonly callOutRisePx: number;
}

/** Share of `durationMs` that `ageMs` has passed, clamped to 0..1. */
function progress(ageMs: number, durationMs: number): number {
  return Math.min(1, Math.max(0, ageMs / durationMs));
}

/** Scale of the casting circle `ageMs` after the cast: the start scale growing linearly to 1. */
export function castCircleScale(ageMs: number, timing: CastLookTiming): number {
  const done = progress(ageMs, timing.circleDurationMs);
  return timing.circleStartScale + (1 - timing.circleStartScale) * done;
}

/** Alpha of the casting circle `ageMs` after the cast: the start alpha fading linearly to 0. */
export function castCircleAlpha(ageMs: number, timing: CastLookTiming): number {
  return timing.circleStartAlpha * (1 - progress(ageMs, timing.circleDurationMs));
}

/** True while the casting circle shows (0 <= age < duration). */
export function isCastCircleShown(ageMs: number, timing: CastLookTiming): boolean {
  return ageMs >= 0 && ageMs < timing.circleDurationMs;
}

/** How many px the call-out has risen `ageMs` after the cast (linear, 0 to `callOutRisePx`). */
export function callOutRise(ageMs: number, timing: CastLookTiming): number {
  return timing.callOutRisePx * progress(ageMs, timing.callOutDurationMs);
}

/** Alpha of the call-out: 1 until the fade start, then linear to 0 at the duration. */
export function callOutAlpha(ageMs: number, timing: CastLookTiming): number {
  const fadeLengthMs = timing.callOutDurationMs - timing.callOutFadeStartMs;
  return 1 - progress(ageMs - timing.callOutFadeStartMs, fadeLengthMs);
}

/** True while the call-out shows (0 <= age < duration). */
export function isCallOutShown(ageMs: number, timing: CastLookTiming): boolean {
  return ageMs >= 0 && ageMs < timing.callOutDurationMs;
}

/** The call-out text for a skill name: "Magnum Break!!". */
export function callOutText(name: string): string {
  return `${name}!!`;
}

/**
 * True when a skill may call out again: it never did (`lastCallMs` is NaN) or at least
 * `minGapMs` of run clock passed since its last call-out.
 */
export function callOutDue(lastCallMs: number, nowMs: number, minGapMs: number): boolean {
  return Number.isNaN(lastCallMs) || nowMs - lastCallMs >= minGapMs;
}

/** True if a skill with these tags shows the casting circle: magic skills only. */
export function usesCastCircle(tags: SkillTags): boolean {
  return tags.damageType === 'magic';
}
