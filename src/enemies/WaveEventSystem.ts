import type { EnemyId } from '../data/enemies';
import { WAVE_EVENT_TUNING } from '../data/waveEvents';
import type { StageDef } from '../data/stages';
import { WORLD } from '../data/world';
import type { Player } from '../player/Player';
import { gameRng } from '../shared/rng';
import type { Vec2 } from '../shared/vec2';
import type { StageBanner } from '../ui/StageBanner';
import type { EnemySystem } from './EnemySystem';
import {
  crossDirection,
  isEventDue,
  ringPoint,
  swarmMemberPoint,
  type SwarmLayout,
  type WaveEventDef,
  type WaveEventKind,
} from './rules/waveEvents';

/**
 * Runs the stage's scripted wave events: a closing ring or a crossing swarm, spawned from free
 * regular slots as event enemies (outside the spawner's cap). The counters are run totals; only
 * the schedule cursor restarts with each stage.
 */
export class WaveEventSystem {
  /** Index of the next event of the current stage's schedule. */
  nextIndex = 0;
  /** Events fired this run. */
  fired = 0;
  rings = 0;
  swarms = 0;
  /** Event enemies spawned this run. */
  spawned = 0;
  /** Event enemies that found no free slot this run. */
  skipped = 0;
  lastKind: WaveEventKind | null = null;
  /** Stage ms the last event fired at; -1 before any. */
  lastAtMs = -1;
  /** Stage ms at which the event banner hides; -1 when none is pending. */
  private bannerHideAtMs = -1;
  private readonly point: Vec2 = { x: 0, y: 0 };
  private readonly direction: Vec2 = { x: 0, y: 0 };
  private readonly layout: SwarmLayout = {
    startDistance: WORLD.spawnRingRadius,
    spacing: WAVE_EVENT_TUNING.swarmSpacingPx,
    rows: 0,
    perRow: 0,
  };

  constructor(
    private readonly enemies: EnemySystem,
    private readonly player: Player,
    private readonly banner: StageBanner,
  ) {}

  /**
   * Once per frame from `StageSystem.update` (not during a clear), with the after-tick stage time.
   * Hides an expired event banner, then fires every due event. An event due while spawning is
   * switched off is dropped, not queued. No allocation.
   */
  update(stageMs: number, def: StageDef, spawningEnabled: boolean): void {
    if (this.bannerHideAtMs >= 0 && stageMs >= this.bannerHideAtMs) {
      this.bannerHideAtMs = -1;
      this.banner.hide();
    }
    while (isEventDue(def.events, this.nextIndex, stageMs)) {
      if (spawningEnabled) this.fire(def.events[this.nextIndex]!, def.roster, stageMs);
      this.nextIndex++;
    }
  }

  /**
   * Spawns `event` around the player now and shows its warning banner. Event enemies take free
   * regular slots only; those that find none are counted in `skipped`. Does not touch the cursor.
   */
  fire(event: WaveEventDef, roster: StageDef['roster'], stageMs: number): void {
    const enemyId = roster[event.role];
    if (event.kind === 'ring') this.fireRing(event.count, enemyId);
    else this.fireSwarm(event.rows, event.perRow, enemyId);
    this.fired++;
    this.lastKind = event.kind;
    this.lastAtMs = stageMs;
    const isRing = event.kind === 'ring';
    this.banner.show(isRing ? WAVE_EVENT_TUNING.ringBanner : WAVE_EVENT_TUNING.swarmBanner);
    this.bannerHideAtMs = stageMs + WAVE_EVENT_TUNING.bannerMs;
  }

  /** Restarts the schedule for a new stage; the banner stays for the caller to replace. */
  resetForStage(): void {
    this.nextIndex = 0;
    this.bannerHideAtMs = -1;
  }

  private fireRing(count: number, enemyId: EnemyId): void {
    this.rings++;
    for (let index = 0; index < count; index++) {
      ringPoint(this.player.x, this.player.y, WORLD.spawnRingRadius, index, count, this.point);
      const enemy = this.enemies.spawnAt(enemyId, this.point.x, this.point.y);
      this.countSpawn(enemy === null);
      enemy?.markFromEvent();
    }
  }

  private fireSwarm(rows: number, perRow: number, enemyId: EnemyId): void {
    this.swarms++;
    // Exactly one draw per swarm, even when no slot is free, so the stream stays aligned.
    const angle = gameRng('events').float(0, Math.PI * 2);
    crossDirection(angle, this.direction);
    this.layout.rows = rows;
    this.layout.perRow = perRow;
    const count = rows * perRow;
    for (let index = 0; index < count; index++) {
      swarmMemberPoint(this.player.x, this.player.y, angle, this.layout, index, this.point);
      const enemy = this.enemies.spawnAt(enemyId, this.point.x, this.point.y);
      this.countSpawn(enemy === null);
      if (enemy === null) continue;
      enemy.markFromEvent();
      enemy.startCrossing(this.direction.x, this.direction.y);
    }
  }

  private countSpawn(missed: boolean): void {
    if (missed) this.skipped++;
    else this.spawned++;
  }
}
