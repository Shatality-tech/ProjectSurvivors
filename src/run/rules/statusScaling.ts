import type { StatusApplication } from '../../enemies/rules/statusTypes';

/**
 * Writes into `target` the application `source` after the stat scaling: a knockback's strength
 * (px) times `pushScale`, and the duration times `durationScale` when the status uses a duration.
 * `source` is never touched (callers own their scratch objects); `target` is overwritten in full,
 * so one reused target allocates nothing.
 */
export function scaledApplication(
  source: StatusApplication,
  target: StatusApplication,
  isKnockback: boolean,
  usesDuration: boolean,
  pushScale: number,
  durationScale: number,
): void {
  target.durationMs = usesDuration ? source.durationMs * durationScale : source.durationMs;
  target.strength = isKnockback ? source.strength * pushScale : source.strength;
  target.sourceX = source.sourceX;
  target.sourceY = source.sourceY;
}
