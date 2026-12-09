import { STAGE_TIMING, type StageDef } from '../data/stages';
import { FRAME_MS } from '../run/rules/runClock';
import { stageSpawnRate, type StageTransition } from '../run/rules/stageFlow';
import { createSpawnAccumulator, type SpawnAccumulator } from './rules/spawnAccumulator';
import { pickWeighted, soleType, waveAt } from './rules/waveSchedule';
import { gameRng } from '../shared/rng';
import type { EnemySystem } from './EnemySystem';
import { isSpawningEnabled } from '../run/runOverrides';

/** What the spawner reads of the running stage (implemented by `StageSystem`). */
export interface SpawnStageView {
  /** The stage being played: roster and wave table. */
  readonly def: StageDef;
  /** True once the stage enraged (spawn rate boost). */
  readonly enraged: boolean;
  /** The running transition; nothing spawns during 'clear'. */
  readonly transition: StageTransition | null;
  /** Exact stage ms at the start of the ticked frames, or -1 when the stage has no such frame yet. */
  frameStartMs(totalFrames: number, tickedFrames: number): number;
}

/**
 * Spawns the regular enemies of the current stage on the ring, following its wave table (rows are
 * stage time) and roster. The boss is not spawned here: the StageSystem owns it.
 */
export class Spawner {
  private readonly accumulator: SpawnAccumulator = createSpawnAccumulator();

  constructor(private readonly enemies: EnemySystem) {}

  /**
   * Called from GameScene.update after the clock advanced. `totalFrames` is the clock's frame count
   * after the tick. Order matters for determinism (RNG draws): one type roll (only when the row
   * mixes several types) and one angle roll per spawn. Spawns due while spawning is disabled (test
   * flag) are dropped, not queued; spawns due at the row's cap fuse into an existing enemy of
   * that type (type roll on the `fusions` stream) or are dropped when none can take a fuse. Nothing spawns during the clear
   * phase, nor on the frame a stage loaded (it has no stage time yet).
   */
  update(tickedFrames: number, totalFrames: number, stage: SpawnStageView): void {
    if (stage.transition === 'clear') return;
    // The time the ticked frames started at: with after-tick time, the spawn due on the frame
    // that lands exactly on a row boundary would already use the next row's cap.
    const frameStartMs = stage.frameStartMs(totalFrames, tickedFrames);
    if (frameStartMs < 0) return;
    const row = waveAt(stage.def.waves, frameStartMs);
    const spawnsPerSecond = stageSpawnRate(
      row.spawnsPerSecond,
      stage.enraged,
      STAGE_TIMING.enrageSpawnFactor,
    );
    const due = this.accumulator.advance(tickedFrames * FRAME_MS, spawnsPerSecond);
    // Wave event enemies are extra pressure: the cap counts only the stream's own enemies.
    let streamAlive = due > 0 ? this.enemies.streamAliveCount() : 0;
    for (let i = 0; i < due; i++) {
      if (!isSpawningEnabled()) continue;
      if (streamAlive >= row.maxAlive) {
        // At the cap the spawn fuses into an existing enemy; its type roll uses its own stream.
        const fusedRole =
          soleType(row.mix) ?? pickWeighted(row.mix, gameRng('fusions').float(0, 100));
        this.enemies.fusion.fuseInto(stage.def.roster[fusedRole]);
        continue;
      }
      const role = soleType(row.mix) ?? pickWeighted(row.mix, gameRng('spawns').float(0, 100));
      if (this.enemies.spawnOnRing(stage.def.roster[role]) !== null) {
        streamAlive++;
      } else {
        // The pool is full of event enemies while the stream is under its cap: fuse instead of
        // losing the spawn (same role, no extra draw).
        this.enemies.fusion.fuseInto(stage.def.roster[role]);
      }
    }
  }

  /** Starts the next stage's spawning from a clean accumulator. */
  resetForStage(): void {
    this.accumulator.reset();
  }
}
