import Phaser from 'phaser';
import { LINE_ART } from '../../../data/art';
import { DRILL_LOOK, FLURRY_LOOK } from '../../../data/skillLooks';
import { MAX_STRIKE_SKILLS } from '../../../data/skills';
import type { Player } from '../../../player/Player';
import { registerPool } from '../../../shared/poolRegistry';
import { TEXTURE_KEYS } from '../../../shared/textureKeys';
import { fadeAlpha } from '../../rules/skillLooks';

/** Where a drill or flurry strike aims: the line from the player to the target. */
export interface EvolutionAim {
  /** Direction from the player to the target, degrees. */
  readonly angleDeg: number;
  readonly targetX: number;
  readonly targetY: number;
}

/**
 * The looks of the spear strike evolutions, preallocated per strike slot: Clashing Spiral's drill
 * (one gold streak spinning along the line to the target) and Hundred Spears' flurry (three jab
 * streaks fanned apart, shown one after another). Looks only: no bodies, no RNG, run clock only, so
 * a pause freezes them. The pools `drillStreaks` and `flurryStreaks` count the visible images.
 */
export class StrikeEvolutionLooks {
  private readonly drills: Phaser.GameObjects.Image[] = [];
  private readonly flurries: Phaser.GameObjects.Image[] = [];
  private readonly drillStartMs = new Float64Array(MAX_STRIKE_SKILLS);
  private readonly drillUntilMs = new Float64Array(MAX_STRIKE_SKILLS);
  private readonly drillAngleDeg = new Float64Array(MAX_STRIKE_SKILLS);
  private readonly drillTargetX = new Float64Array(MAX_STRIKE_SKILLS);
  private readonly drillTargetY = new Float64Array(MAX_STRIKE_SKILLS);
  private readonly drillScaleX = new Float64Array(MAX_STRIKE_SKILLS);
  private readonly flurryStartMs = new Float64Array(MAX_STRIKE_SKILLS);
  private readonly flurryUntilMs = new Float64Array(MAX_STRIKE_SKILLS);
  private readonly flurryAngleDeg = new Float64Array(MAX_STRIKE_SKILLS);
  private readonly flurryScaleX = new Float64Array(MAX_STRIKE_SKILLS);
  private visibleDrills = 0;
  private visibleFlurries = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
  ) {
    for (let slot = 0; slot < MAX_STRIKE_SKILLS; slot++) {
      this.drills.push(this.newStreak(scene, 0.5));
      for (let streak = 0; streak < FLURRY_LOOK.streaks; streak++) {
        this.flurries.push(this.newStreak(scene, 0));
      }
    }
  }

  /** Adds the two pools to the registry; called after every other kind module's pools, before the cast looks (which stay the last two). */
  registerPools(): void {
    registerPool({
      name: 'drillStreaks',
      active: () => this.visibleDrills,
      total: () => MAX_STRIKE_SKILLS,
    });
    registerPool({
      name: 'flurryStreaks',
      active: () => this.visibleFlurries,
      total: () => MAX_STRIKE_SKILLS * FLURRY_LOOK.streaks,
    });
  }

  /** Starts the drill of the strike in `slot` at run-clock time `nowMs`. */
  startDrill(slot: number, nowMs: number, aim: EvolutionAim): void {
    const distance = Math.hypot(aim.targetX - this.player.x, aim.targetY - this.player.y);
    this.drillStartMs[slot] = nowMs;
    this.drillUntilMs[slot] = nowMs + DRILL_LOOK.goneMs;
    this.drillAngleDeg[slot] = aim.angleDeg;
    this.drillTargetX[slot] = aim.targetX;
    this.drillTargetY[slot] = aim.targetY;
    this.drillScaleX[slot] = distance / LINE_ART.thrustWidth;
    this.drills[slot]!.setTint(DRILL_LOOK.color);
  }

  /** Starts the flurry of the strike in `slot` at run-clock time `nowMs`. */
  startFlurry(slot: number, nowMs: number, aim: EvolutionAim, color: number): void {
    const distance = Math.hypot(aim.targetX - this.player.x, aim.targetY - this.player.y);
    this.flurryStartMs[slot] = nowMs;
    this.flurryAngleDeg[slot] = aim.angleDeg;
    this.flurryScaleX[slot] = distance / LINE_ART.thrustWidth;
    const lastStreak = FLURRY_LOOK.streaks - 1;
    this.flurryUntilMs[slot] = nowMs + lastStreak * FLURRY_LOOK.staggerMs + FLURRY_LOOK.streakMs;
    for (let streak = 0; streak < FLURRY_LOOK.streaks; streak++) {
      this.flurries[slot * FLURRY_LOOK.streaks + streak]!.setTint(color);
    }
  }

  /** Spins and fades the drill, shows the flurry streaks in turn; call once per frame per slot. */
  update(slot: number, nowMs: number): void {
    this.updateDrill(slot, nowMs);
    this.updateFlurry(slot, nowMs);
  }

  /** Recounts the visible images for the pool entries. */
  refreshCounts(nowMs: number): void {
    let drillCount = 0;
    let flurryCount = 0;
    for (let slot = 0; slot < MAX_STRIKE_SKILLS; slot++) {
      if (nowMs < this.drillUntilMs[slot]!) drillCount++;
      for (let streak = 0; streak < FLURRY_LOOK.streaks; streak++) {
        if (this.isFlurryStreakShowing(slot, streak, nowMs)) flurryCount++;
      }
    }
    this.visibleDrills = drillCount;
    this.visibleFlurries = flurryCount;
  }

  /** Hides everything and cancels the animations (the run ended, or the slots moved). */
  hide(): void {
    for (let slot = 0; slot < MAX_STRIKE_SKILLS; slot++) {
      this.drillUntilMs[slot] = 0;
      this.flurryUntilMs[slot] = 0;
      this.drills[slot]!.setVisible(false);
    }
    for (let index = 0; index < this.flurries.length; index++) {
      this.flurries[index]!.setVisible(false);
    }
    this.visibleDrills = 0;
    this.visibleFlurries = 0;
  }

  /** Called from the scene's SHUTDOWN (plain images do not destroy themselves). */
  destroy(): void {
    for (const image of this.drills) image.destroy();
    for (const image of this.flurries) image.destroy();
  }

  private newStreak(scene: Phaser.Scene, originX: number): Phaser.GameObjects.Image {
    // Above the strike jab and slash (1.6 / 1.65), as the line looks are.
    return scene.add
      .image(0, 0, TEXTURE_KEYS.lineThrust)
      .setOrigin(originX, 0.5)
      .setDepth(1.7)
      .setVisible(false);
  }

  /** The drill: a streak centred between the player and the target, spinning about its middle. */
  private updateDrill(slot: number, nowMs: number): void {
    const drill = this.drills[slot]!;
    if (nowMs >= this.drillUntilMs[slot]!) {
      drill.setVisible(false);
      return;
    }
    const elapsedMs = nowMs - this.drillStartMs[slot]!;
    const spin = Math.min(elapsedMs / DRILL_LOOK.spinMs, 1) * DRILL_LOOK.spinDeg;
    drill
      .setPosition(
        (this.player.x + this.drillTargetX[slot]!) / 2,
        (this.player.y + this.drillTargetY[slot]!) / 2,
      )
      .setAngle(this.drillAngleDeg[slot]! + spin)
      .setScale(this.drillScaleX[slot], LINE_ART.thrustThicknessScale)
      .setAlpha(fadeAlpha(elapsedMs, DRILL_LOOK.goneMs))
      .setVisible(true);
  }

  /** The flurry: streak k appears `k * staggerMs` after the strike and fades over `streakMs`. */
  private updateFlurry(slot: number, nowMs: number): void {
    for (let streak = 0; streak < FLURRY_LOOK.streaks; streak++) {
      const image = this.flurries[slot * FLURRY_LOOK.streaks + streak]!;
      if (!this.isFlurryStreakShowing(slot, streak, nowMs)) {
        image.setVisible(false);
        continue;
      }
      const elapsedMs = nowMs - this.flurryStartMs[slot]! - streak * FLURRY_LOOK.staggerMs;
      const fanOffsetDeg = (streak - (FLURRY_LOOK.streaks - 1) / 2) * FLURRY_LOOK.fanDeg;
      image
        .setPosition(this.player.x, this.player.y)
        .setAngle(this.flurryAngleDeg[slot]! + fanOffsetDeg)
        .setScale(this.flurryScaleX[slot], LINE_ART.thrustThicknessScale)
        .setAlpha(fadeAlpha(elapsedMs, FLURRY_LOOK.streakMs))
        .setVisible(true);
    }
  }

  private isFlurryStreakShowing(slot: number, streak: number, nowMs: number): boolean {
    const startsMs = this.flurryStartMs[slot]! + streak * FLURRY_LOOK.staggerMs;
    return (
      nowMs >= startsMs &&
      nowMs < startsMs + FLURRY_LOOK.streakMs &&
      nowMs < this.flurryUntilMs[slot]!
    );
  }
}
