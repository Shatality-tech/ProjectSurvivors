import type { Vec2 } from '../../shared/vec2';
import type { EnemyRole } from './waveSchedule';

/** The two scripted wave event kinds. */
export type WaveEventKind = 'ring' | 'swarm';

/** A circle of `count` enemies around the player that walks in. */
export interface RingEventDef {
  readonly kind: 'ring';
  /** Stage ms at which it fires. */
  readonly atMs: number;
  /** Which roster role the members are. */
  readonly role: EnemyRole;
  readonly count: number;
}

/** A band of `rows` x `perRow` enemies that runs straight through the player's spot and leaves. */
export interface SwarmEventDef {
  readonly kind: 'swarm';
  readonly atMs: number;
  /** Must resolve to a chasing enemy on every stage. */
  readonly role: EnemyRole;
  readonly rows: number;
  readonly perRow: number;
}

/** One entry of a stage's event schedule. */
export type WaveEventDef = RingEventDef | SwarmEventDef;

/** Where a swarm's members start; one object per event, refilled, never built per member. */
export interface SwarmLayout {
  /** Distance from the player to the band's front centre, px. */
  startDistance: number;
  /** Sideways and row-to-row gap, px. */
  spacing: number;
  rows: number;
  perRow: number;
}

/** How many enemies `event` spawns. */
export function eventCount(event: WaveEventDef): number {
  return event.kind === 'ring' ? event.count : event.rows * event.perRow;
}

/**
 * True when the event at the cursor `nextIndex` exists and its time has come (`stageMs >= atMs`,
 * the same test as the elite). The caller advances the cursor, so each event fires once.
 */
export function isEventDue(
  events: readonly WaveEventDef[],
  nextIndex: number,
  stageMs: number,
): boolean {
  const next = events[nextIndex];
  return next !== undefined && stageMs >= next.atMs;
}

/**
 * Point `index` of `count` evenly spaced on a circle around (`centreX`, `centreY`); the first is at
 * angle 0 (+x), the step is 2 pi / count. Writes into `out` and returns it.
 */
export function ringPoint(
  centreX: number,
  centreY: number,
  radius: number,
  index: number,
  count: number,
  out: Vec2,
): Vec2 {
  const angle = (index * 2 * Math.PI) / count;
  out.x = centreX + Math.cos(angle) * radius;
  out.y = centreY + Math.sin(angle) * radius;
  return out;
}

/** Unit direction a swarm crosses in for start angle `angle`: back through the centre. Writes into `out`. */
export function crossDirection(angle: number, out: Vec2): Vec2 {
  out.x = -Math.cos(angle);
  out.y = -Math.sin(angle);
  return out;
}

/**
 * Start point of swarm member `index` (row-major). The band's front centre is `startDistance` from
 * (`centreX`, `centreY`) at `angle`; columns spread sideways around it, later rows trail behind the
 * front (further from the centre). Writes into `out` and returns it.
 */
export function swarmMemberPoint(
  centreX: number,
  centreY: number,
  angle: number,
  layout: SwarmLayout,
  index: number,
  out: Vec2,
): Vec2 {
  const cosAngle = Math.cos(angle);
  const sinAngle = Math.sin(angle);
  const row = Math.floor(index / layout.perRow);
  const column = index % layout.perRow;
  const sideOffset = (column - (layout.perRow - 1) / 2) * layout.spacing;
  const trailOffset = row * layout.spacing;
  // Side axis is (-sin, cos); the trail points away from the player, along (cos, sin).
  out.x = centreX + cosAngle * (layout.startDistance + trailOffset) - sinAngle * sideOffset;
  out.y = centreY + sinAngle * (layout.startDistance + trailOffset) + cosAngle * sideOffset;
  return out;
}
