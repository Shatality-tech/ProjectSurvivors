import { STAGE_TIMING } from '../data/stages';
import { FRAME_MS } from '../run/rules/runClock';
import type { GameScene } from '../run/GameScene';

/** Slots the event bench leaves free for the ring (24) and the swarm (20) it fires. */
export const BENCH_EVENT_RESERVED_SLOTS = 44;

/** Warm-up frames the event bench needs so stage time is past the stage name banner. */
export const BENCH_EVENT_MIN_WARMUP_FRAMES = Math.ceil(STAGE_TIMING.nameBannerMs / FRAME_MS) + 1;

/** Timed frame from which the second swarm may fire (the first one has left by about frame 375). */
export const BENCH_SECOND_SWARM_FRAME = 420;

/** Stage 1 schedule indexes of the events the bench fires: the ring of 24 and the swarm of 20. */
const BENCH_RING_INDEX = 3;
const BENCH_SWARM_INDEX = 2;

/**
 * Fires the bench's ring and swarm (`withRing` false fires the swarm only) around the player now,
 * then gives every event enemy the bench HP so the bolts cannot kill them. Calls the event system
 * directly: the `startWaveEvent` hook refuses while the stage name banner shows, which is where a
 * bench run starts. Untimed: called between frames.
 */
export function fireBenchEvents(scene: GameScene, withRing: boolean, benchHp: number): void {
  const stages = scene.stages;
  const events = stages.def.events;
  const roster = stages.def.roster;
  if (withRing) scene.waveEvents.fire(events[BENCH_RING_INDEX]!, roster, stages.stageMs);
  scene.waveEvents.fire(events[BENCH_SWARM_INDEX]!, roster, stages.stageMs);
  const members = scene.enemies.members();
  for (let slot = 0; slot < scene.enemies.totalCount(); slot++) {
    const enemy = members[slot]!;
    if (enemy.active && enemy.fromEvent) {
      enemy.hp = benchHp;
      enemy.maxHp = benchHp;
    }
  }
}
