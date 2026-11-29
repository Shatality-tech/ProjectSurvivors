import { EARLY_WAVE } from '../data/waves';
import { FRAME_MS } from '../logic/runClock';
import { createSpawnTimer, type SpawnTimer } from '../logic/spawnTimer';
import type { EnemySystem } from './EnemySystem';

/** Phase 2 constant spawner: one enemy per interval on the ring, up to a cap of live enemies. */
export class Spawner {
  private readonly timer: SpawnTimer = createSpawnTimer(EARLY_WAVE.spawnIntervalMs);

  constructor(private readonly enemies: EnemySystem) {}

  /**
   * Called from GameScene.update with the frames the run clock just ticked, so spawn time equals
   * run-clock time. Spawns due while at the cap are dropped, not queued.
   */
  update(tickedFrames: number): void {
    const due = this.timer.advance(tickedFrames * FRAME_MS);
    for (let i = 0; i < due; i++) {
      if (this.enemies.activeCount() < EARLY_WAVE.maxAlive) {
        this.enemies.spawnOnRing(EARLY_WAVE.enemy);
      }
    }
  }
}
