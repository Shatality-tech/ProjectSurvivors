import type Phaser from 'phaser';
import type { Enemy } from '../../../enemies/Enemy';
import { LINE_ART } from '../../../data/art';
import { LAUNCH_TRAIL } from '../../../data/skillLooks';
import { MAX_LAUNCH_TARGETS, MAX_STRIKE_SKILLS } from '../../../data/skills';
import { registerPool } from '../../../shared/poolRegistry';
import { TEXTURE_KEYS } from '../../../shared/textureKeys';
import { fadeAlpha } from '../../rules/skillLooks';
import type { StrikeLaunch } from './StrikeLaunch';

const TRAIL_COUNT = MAX_STRIKE_SKILLS * MAX_LAUNCH_TARGETS;

/**
 * The looks of launch strikes (Bowling Bash): one preallocated brown dust trail per launched
 * target of each strike slot, laid along the launch path as wide as the target and fading over
 * `LAUNCH_TRAIL.fadeMs`, and an orange motion streak that follows each launched target while it
 * flies (while its `passesThrough` flag is set). Looks only: run clock, no bodies, no RNG. The
 * pool `launchTrails` counts the visible trails, `launchStreaks` the visible streaks.
 */
export class LaunchTrails {
  private readonly images: Phaser.GameObjects.Image[] = [];
  private readonly streaks: Phaser.GameObjects.Image[] = [];
  /** The launched enemy each streak follows; null when none. */
  private readonly followed: (Enemy | null)[] = new Array<Enemy | null>(TRAIL_COUNT).fill(null);
  private readonly streakStartX = new Float64Array(TRAIL_COUNT);
  private readonly streakStartY = new Float64Array(TRAIL_COUNT);
  private visibleStreaks = 0;
  private readonly startMs = new Float64Array(TRAIL_COUNT);
  /** Run-clock time until which each trail shows; 0 = hidden. */
  private readonly untilMs = new Float64Array(TRAIL_COUNT);
  private visibleCount = 0;

  constructor(scene: Phaser.Scene) {
    for (let index = 0; index < TRAIL_COUNT; index++) {
      // Under the strike flash (1.5): the dust sits on the ground.
      this.images.push(
        scene.add
          .image(0, 0, TEXTURE_KEYS.launchBand)
          .setOrigin(0, 0.5)
          .setTint(LAUNCH_TRAIL.color)
          .setDepth(1.4)
          .setVisible(false),
      );
      this.streaks.push(
        scene.add
          .image(0, 0, TEXTURE_KEYS.launchBand)
          .setOrigin(1, 0.5)
          .setTint(LAUNCH_TRAIL.streakColor)
          .setDepth(1.55)
          .setVisible(false),
      );
    }
  }

  /** Adds the pool to the registry; called by the scene after every other pool exists. */
  registerPools(): void {
    registerPool({
      name: 'launchTrails',
      active: () => this.visibleCount,
      total: () => TRAIL_COUNT,
    });
    registerPool({
      name: 'launchStreaks',
      active: () => this.visibleStreaks,
      total: () => TRAIL_COUNT,
    });
  }

  /**
   * Lays one trail per planned path of `launch` for strike slot `slot`, starting at run-clock
   * `nowMs`: from the target's position at cast along the path, as wide as the target.
   */
  startAll(slot: number, nowMs: number, launch: StrikeLaunch): void {
    for (let path = 0; path < launch.pathCount; path++) {
      const index = slot * MAX_LAUNCH_TARGETS + path;
      this.startMs[index] = nowMs;
      this.untilMs[index] = nowMs + LAUNCH_TRAIL.fadeMs;
      this.images[index]!.setPosition(launch.startXOf(path), launch.startYOf(path))
        .setAngle(launch.angleDegOf(path))
        .setScale(
          launch.lengthOf(path) / LINE_ART.thrustWidth,
          (2 * launch.targetRadiusOf(path) * LAUNCH_TRAIL.widthScale) / LINE_ART.thrustHeight,
        )
        .setAlpha(LAUNCH_TRAIL.alpha)
        .setVisible(true);
      this.followed[index] = launch.targetOf(path);
      this.streakStartX[index] = launch.startXOf(path);
      this.streakStartY[index] = launch.startYOf(path);
      this.streaks[index]!.setAngle(launch.angleDegOf(path)).setScale(
        0,
        (2 * launch.targetRadiusOf(path) * LAUNCH_TRAIL.streakWidthScale) / LINE_ART.thrustHeight,
      );
    }
  }

  /** Fades and hides the trails; call once per frame. */
  update(nowMs: number): void {
    let visible = 0;
    for (let index = 0; index < TRAIL_COUNT; index++) {
      if (nowMs >= this.untilMs[index]!) {
        this.images[index]!.setVisible(false);
        continue;
      }
      visible++;
      const elapsedMs = nowMs - this.startMs[index]!;
      this.images[index]!.setAlpha(LAUNCH_TRAIL.alpha * fadeAlpha(elapsedMs, LAUNCH_TRAIL.fadeMs));
    }
    this.visibleCount = visible;
    this.updateStreaks();
  }

  /** Number of trails currently showing. */
  visibleTrails(): number {
    return this.visibleCount;
  }

  /** Hides everything and cancels the fades (the run ended, or a skill was swapped). */
  hide(): void {
    for (let index = 0; index < TRAIL_COUNT; index++) {
      this.untilMs[index] = 0;
      this.images[index]!.setVisible(false);
      this.streaks[index]!.setVisible(false);
      this.followed[index] = null;
    }
    this.visibleCount = 0;
    this.visibleStreaks = 0;
  }

  /** Called from the scene's SHUTDOWN (plain images do not destroy themselves). */
  destroy(): void {
    for (let index = 0; index < TRAIL_COUNT; index++) {
      this.images[index]!.destroy();
      this.streaks[index]!.destroy();
    }
  }

  /**
   * Draws each streak behind its launched target while the target flies: from the target back
   * along the path, as long as it has flown (at most `streakLengthPx`). Hides it when the flight
   * is over, the enemy was killed or the run ended.
   */
  private updateStreaks(): void {
    let visible = 0;
    for (let index = 0; index < TRAIL_COUNT; index++) {
      const enemy = this.followed[index];
      const streak = this.streaks[index]!;
      if (!enemy || !enemy.active || !enemy.passesThrough) {
        this.followed[index] = null;
        streak.setVisible(false);
        continue;
      }
      visible++;
      const flownPx = Math.hypot(
        enemy.x - this.streakStartX[index]!,
        enemy.y - this.streakStartY[index]!,
      );
      const lengthPx = Math.min(flownPx, LAUNCH_TRAIL.streakLengthPx);
      streak
        .setPosition(enemy.x, enemy.y)
        .setScale(lengthPx / LINE_ART.thrustWidth, streak.scaleY)
        .setAlpha(LAUNCH_TRAIL.streakAlpha)
        .setVisible(true);
    }
    this.visibleStreaks = visible;
  }

  /** Texture key of the dust trail images (stays set after they hide); for the test API. */
  textureKey(): string {
    return this.images[0]!.texture.key;
  }
}
