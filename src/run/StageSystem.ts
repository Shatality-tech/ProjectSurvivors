import { getAudio } from '../audio/AudioDirector';
import type { CardId } from '../data/cards';
import { ELITE_TUNING } from '../data/pickups';
import { STAGE_TIMING, STAGES, type StageDef } from '../data/stages';
import type { EnemySystem } from '../enemies/EnemySystem';
import type { SpawnStageView, Spawner } from '../enemies/Spawner';
import type { WaveEventSystem } from '../enemies/WaveEventSystem';
import { waveAt } from '../enemies/rules/waveSchedule';
import type { GemSystem } from '../progression/GemSystem';
import type { StageBanner } from '../ui/StageBanner';
import type { RunClock } from './rules/runClock';
import { isSpawningEnabled } from './runOverrides';
import {
  advanceTransition,
  createStageProgress,
  isBossDue,
  isEliteDue,
  isEnrageDue,
  jumpTo,
  stageAt,
  stageElapsedMs,
  stageFrameStartMs,
  startClear,
  type MvpHold,
  type StageTransition,
} from './rules/stageFlow';
import type { ScrollingGround } from './ScrollingGround';

/** The parts of the run the stage flow drives. Created once per run by GameScene. */
export interface StageSystemParts {
  readonly clock: RunClock;
  readonly enemies: EnemySystem;
  readonly gems: GemSystem;
  readonly spawner: Spawner;
  readonly waveEvents: WaveEventSystem;
  readonly ground: ScrollingGround;
  readonly banner: StageBanner;
  /** Called when a stage clear empties the field: player statuses, fire walls and their looks go. */
  readonly onFieldCleared: () => void;
  /** Credits the XP of gems the clear collected, exactly like a gem the player picked up. */
  readonly creditGemXp: (xp: number) => void;
  /** Opens the MVP chest with the stage boss's card (pauses the run until a card is picked). */
  readonly openMvpChest: (bossCard: CardId) => void;
  /** True while an MVP chest pick waits for a card (the clear phase is held until it is picked). */
  readonly isMvpPickPending: () => boolean;
  /** Drops a pending MVP pick (a stage jump). */
  readonly dropMvpPick: () => void;
}

/** Banner text of the clear phase: plain for a stage without an MVP chest, "MVP!" with one. */
const CLEAR_BANNER_TEXT = 'Stage clear';
const MVP_BANNER_TEXT = 'MVP!';

/**
 * The stage engine of one run: which stage is playing, its clock, its boss and enrage, and the
 * transition to the next stage (clear the field, banner, new ground / roster / music). The rules
 * live in `rules/stageFlow.ts`; this class applies them to the Phaser parts. A boss kill only sets
 * a flag (`onBossKilled`): the clear itself runs in `update`, never inside a physics callback or a
 * skill loop.
 */
export class StageSystem implements SpawnStageView {
  /** True once the last stage's boss was killed: the run is won. */
  finalBossKilled = false;
  private readonly progress = createStageProgress(1, 0);
  private readonly clearFrames = framesFor(STAGE_TIMING.clearBannerMs);
  private readonly nameFrames = framesFor(STAGE_TIMING.nameBannerMs);
  private clearPending = false;
  /** Reused every frame for `advanceTransition` (no allocation). */
  private readonly mvpHold: MvpHold = { withMvpChest: false, mvpPickPending: false };

  constructor(private readonly parts: StageSystemParts) {}

  /**
   * Once per run frame, after the clock advanced and the skills and status ticks ran, before the
   * spawner. Order: start a pending clear, advance the transition, spawn the boss if due, spawn
   * the elite if due, enrage if due.
   */
  update(frames: number): void {
    if (this.clearPending) {
      this.clearPending = false;
      this.beginClear(frames);
    }
    const mvpCard = this.def.mvpCard;
    this.mvpHold.withMvpChest = mvpCard !== null;
    this.mvpHold.mvpPickPending = this.parts.isMvpPickPending();
    const step = advanceTransition(
      this.progress,
      frames,
      this.clearFrames,
      this.nameFrames,
      this.mvpHold,
    );
    if (step === 'openMvpChest') {
      // The "MVP!" banner would peek out behind the overlay.
      this.parts.banner.hide();
      this.parts.openMvpChest(mvpCard!);
    } else if (step === 'loadNext') this.loadStage();
    else if (step === 'nameDone') this.parts.banner.hide();

    const stageMs = stageElapsedMs(this.progress, frames);
    const def = this.def;
    if (isBossDue(this.progress, stageMs, def.bossAtMs)) {
      this.progress.bossSpawned = true;
      // The boss is the way out of the stage, so it ignores the spawning flag.
      this.parts.enemies.spawnOnRing(def.bossId);
    }
    if (isEliteDue(this.progress, stageMs, ELITE_TUNING.atStageMs, isSpawningEnabled())) {
      this.progress.eliteSpawned = true;
      // Unlike the boss the elite respects the spawning switch, but not the regular alive cap.
      this.parts.enemies.spawnElite(def.roster.brute, ELITE_TUNING.hpFactor, ELITE_TUNING.tint);
    }
    if (this.progress.transition !== 'clear') {
      this.parts.waveEvents.update(stageMs, def, isSpawningEnabled());
    }
    if (isEnrageDue(this.progress, stageMs, def.enrageAtMs)) this.enrage();
  }

  /**
   * Fires event `index` of this stage's schedule now (the `startWaveEvent` hook): ignores the
   * spawning switch and leaves the schedule cursor alone. RangeError unless `index` is an integer
   * inside the schedule; Error while a stage banner is up, so an event banner never replaces it.
   */
  fireWaveEvent(index: number): void {
    const events = this.def.events;
    if (!Number.isInteger(index) || index < 0 || index >= events.length) {
      throw new RangeError(`Wave event index out of range: ${index}`);
    }
    if (this.progress.transition !== null || this.stageMs < STAGE_TIMING.nameBannerMs) {
      throw new Error('Wave event refused while a stage banner is showing');
    }
    this.parts.waveEvents.fire(events[index]!, this.def.roster, this.stageMs);
  }

  /**
   * Combat calls this when a boss died (any boss, also one spawned by the test hook). On the last
   * stage that wins the run, even during its name banner; on the other stages the stage clears on
   * the next `update`, and a kill during a transition is ignored.
   */
  onBossKilled(): void {
    if (this.progress.index === STAGES.length) {
      this.finalBossKilled = true;
      return;
    }
    if (this.progress.transition === null) this.clearPending = true;
  }

  /**
   * Puts the run in stage `index` at stage time 0 right now (the `setStage` hook): empties the
   * field without XP or kills, resets the stage flags, shows the stage's ground and music, no
   * banner. RangeError unless an integer in 1..STAGES.length.
   */
  jumpTo(index: number): void {
    stageAt(STAGES, index);
    this.clearPending = false;
    this.parts.dropMvpPick();
    this.parts.enemies.releaseAll();
    this.parts.gems.releaseAll();
    this.parts.enemies.bossEnrageFactor = 1;
    jumpTo(this.progress, index, this.parts.clock.frames);
    this.parts.waveEvents.resetForStage();
    this.parts.banner.hide();
    this.showStageLook();
    this.parts.spawner.resetForStage();
  }

  /** 1-based index of the stage playing. */
  get index(): number {
    return this.progress.index;
  }

  /** The stage playing. */
  get def(): StageDef {
    return stageAt(STAGES, this.progress.index);
  }

  /** Stage time in ms (rounded like the run clock). */
  get stageMs(): number {
    return stageElapsedMs(this.progress, this.parts.clock.frames);
  }

  /** True once this stage's elite has spawned. */
  get eliteSpawned(): boolean {
    return this.progress.eliteSpawned;
  }

  /** True once this stage enraged. */
  get enraged(): boolean {
    return this.progress.enraged;
  }

  /** The running transition, or null. */
  get transition(): StageTransition | null {
    return this.progress.transition;
  }

  /** Exact stage ms at the start of the ticked frames, or -1 (see `stageFrameStartMs`). */
  frameStartMs(totalFrames: number, tickedFrames: number): number {
    return stageFrameStartMs(this.progress, totalFrames, tickedFrames);
  }

  /**
   * Max alive of the wave row the spawner uses for the frames just ticked (`tickedFrames` ending at
   * the clock's frame count): the same row and time as `Spawner.update`, so the two never disagree
   * on a row boundary. Use 1 when no tick is at hand.
   */
  currentMaxAlive(tickedFrames: number): number {
    const frameStartMs = this.frameStartMs(this.parts.clock.frames, tickedFrames);
    return waveAt(this.def.waves, Math.max(0, frameStartMs)).maxAlive;
  }

  /** Clears the field (the boss is already dead), credits the gems' XP and starts the clear phase. */
  private beginClear(frames: number): void {
    this.parts.enemies.releaseAll();
    this.parts.onFieldCleared();
    const xp = this.parts.gems.releaseAll();
    this.parts.waveEvents.resetForStage();
    startClear(this.progress, frames);
    if (this.def.mvpCard === null) this.parts.banner.show(CLEAR_BANNER_TEXT);
    else this.parts.banner.show(MVP_BANNER_TEXT, 'mvp');
    // Last: it may open a level-up, which pauses the run but never the clock.
    if (xp > 0) this.parts.creditGemXp(xp);
  }

  /** The stage after the clear phase: new ground, music, roster and wave table, name banner. */
  private loadStage(): void {
    this.parts.enemies.bossEnrageFactor = 1;
    this.parts.waveEvents.resetForStage();
    this.showStageLook();
    this.parts.banner.show(this.def.name);
    this.parts.spawner.resetForStage();
  }

  private showStageLook(): void {
    this.parts.ground.setGround(this.def.ground);
    getAudio().playMusic(this.def.music);
  }

  private enrage(): void {
    this.progress.enraged = true;
    const { enemies } = this.parts;
    enemies.bossEnrageFactor = STAGE_TIMING.enrageBossFactor;
    if (enemies.bossAlive()) enemies.boss.enrageFactor = STAGE_TIMING.enrageBossFactor;
  }
}

/** A duration in run-clock frames (60 per second), whole frames. */
function framesFor(durationMs: number): number {
  return Math.round((durationMs * 60) / 1000);
}
