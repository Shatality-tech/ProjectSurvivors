import { BOSS_SPAWN_MS, WAVES } from '../data/waves';
import { FRAME_MS } from '../run/rules/runClock';
import { createSpawnAccumulator, type SpawnAccumulator } from './rules/spawnAccumulator';
import { pickWeighted, soleType, waveAt } from './rules/waveSchedule';
import { gameRng } from '../shared/rng';
import type { EnemySystem } from './EnemySystem';
import { isSpawningEnabled } from '../run/runOverrides';

/** Spawns regular enemies on the ring following the wave table, and the boss once at BOSS_SPAWN_MS. */
export class Spawner {
  private readonly accumulator: SpawnAccumulator = createSpawnAccumulator();
  private bossScheduled = false;

  constructor(private readonly enemies: EnemySystem) {}

  /**
   * Called from GameScene.update after the clock advanced. `totalFrames` is the clock's frame count
   * after the tick and `elapsedMs` its (rounded) time after the tick. Order matters for determinism (RNG draws): boss, then one type roll (only when the row
   * mixes several types) and one angle roll per regular spawn. Spawns due while at the row's cap, or
   * while spawning is disabled (test flag), are dropped, not queued.
   */
  update(tickedFrames: number, totalFrames: number, elapsedMs: number): void {
    // The boss is the win condition, so it ignores the spawning flag. Marked done even if a
    // hook-spawned boss was alive and the spawn returned null.
    if (!this.bossScheduled && elapsedMs >= BOSS_SPAWN_MS) {
      this.bossScheduled = true;
      this.enemies.spawnOnRing('boss');
    }

    // Use the time the ticked frames started at: with after-tick time, the spawn due on the frame
    // that lands exactly on a row boundary would already use the next row's cap. Computed from frame
    // counts because elapsedMs is rounded and could pick the previous row on a non-aligned boundary.
    const frameStartMs = ((totalFrames - tickedFrames) * 1000) / 60;
    const row = waveAt(WAVES, frameStartMs);
    const due = this.accumulator.advance(tickedFrames * FRAME_MS, row.spawnsPerSecond);
    for (let i = 0; i < due; i++) {
      if (!isSpawningEnabled() || this.enemies.activeCount() >= row.maxAlive) continue;
      const type = soleType(row.mix) ?? pickWeighted(row.mix, gameRng('spawns').float(0, 100));
      this.enemies.spawnOnRing(type);
    }
  }
}
