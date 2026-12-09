import type { WaveEventDef } from '../enemies/rules/waveEvents';

/** The Prontera Culvert event schedule (stage ms); the placeholder stage reuses it. */
export const WAVE_EVENTS: readonly WaveEventDef[] = [
  { kind: 'swarm', atMs: 60_000, role: 'swarmer', rows: 2, perRow: 6 },
  { kind: 'ring', atMs: 105_000, role: 'walker', count: 20 },
  { kind: 'swarm', atMs: 165_000, role: 'swarmer', rows: 2, perRow: 10 },
  { kind: 'ring', atMs: 210_000, role: 'walker', count: 24 },
];

/** Numbers of the wave events. Ring and swarm start radius come from `WORLD.spawnRingRadius`. */
export const WAVE_EVENT_TUNING = {
  /** Sideways and row-to-row gap inside a swarm, px. */
  swarmSpacingPx: 32,
  /** Crossing speed of a swarm member before its slow multiplier, px/s. */
  swarmSpeedPxPerS: 240,
  /** How long the event warning banner shows, ms. */
  bannerMs: 1500,
  ringBanner: 'Surrounded!',
  swarmBanner: 'Swarm!',
} as const;
