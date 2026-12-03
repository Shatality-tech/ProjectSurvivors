import type Phaser from 'phaser';
import { LINE_ART } from '../../../data/art';
import { CONE_LOOK, type ConeLookStyle } from '../../../data/skillLooks';
import { MAX_CONE_SKILLS } from '../../../data/skills';
import { registerPool } from '../../../shared/poolRegistry';
import { TEXTURE_KEYS } from '../../../shared/textureKeys';
import { spearLookTint, type HitLookFlags } from '../../rules/passiveLooks';
import { fadeAlpha } from '../../rules/skillLooks';
import { drawConeFanTexture } from '../../../art/coneFanTexture';

/**
 * The looks of the cone kind, one pair of preallocated images per cone slot: a translucent fan
 * over the cone that fades out by `CONE_LOOK.goneMs`, and a spear streak that sweeps from one edge
 * of the cone to the other over `CONE_LOOK.sweepMs` (or, for a style that does not sweep, lies on the
 * centre line). Each cast brings its own `ConeLookStyle` (colour and fade time). The fan texture is drawn once per cone angle
 * (when the skill is added), a wedge with its apex at the texture centre, so any angle up to a
 * full circle looks right without stretching. Looks only: no bodies, no RNG, run clock only,
 * so a pause freezes them. The pool `coneLooks` counts the slots showing.
 */
export class ConeLooks {
  private readonly fans: Phaser.GameObjects.Image[] = [];
  private readonly streaks: Phaser.GameObjects.Image[] = [];
  private readonly startMs = new Float64Array(MAX_CONE_SKILLS);
  /** Whether each slot's streak sweeps across the cone (else it stays on the centre line). */
  private readonly sweeps: boolean[] = new Array<boolean>(MAX_CONE_SKILLS).fill(true);
  /** How long each slot's look lasts, ms. */
  private readonly goneMs = new Float64Array(MAX_CONE_SKILLS).fill(CONE_LOOK.goneMs);
  /** Run-clock time until which each slot shows; 0 = hidden. */
  private readonly untilMs = new Float64Array(MAX_CONE_SKILLS);
  /** Direction of the cone's middle per slot, degrees. */
  private readonly aimDeg = new Float64Array(MAX_CONE_SKILLS);
  /** Half the cone's angle per slot, degrees. */
  private readonly halfAngleDeg = new Float64Array(MAX_CONE_SKILLS);
  private visibleCount = 0;
  /** Texture key per cone angle in degrees, filled when a cone skill is added. */
  private readonly fanKeys = new Map<number, string>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly player: { readonly x: number; readonly y: number },
    /** Which passives tint the looks; read when a look starts. */
    private readonly lookFlags: HitLookFlags,
  ) {
    for (let slot = 0; slot < MAX_CONE_SKILLS; slot++) {
      // Above the strike looks and below the line looks (1.7), so a sweep never hides a thrust.
      this.fans.push(
        scene.add
          .image(0, 0, TEXTURE_KEYS.lineThrust)
          .setOrigin(0.5, 0.5)
          .setTint(CONE_LOOK.color)
          .setDepth(1.55)
          .setVisible(false),
      );
      this.streaks.push(
        scene.add
          .image(0, 0, TEXTURE_KEYS.lineThrust)
          .setOrigin(0, 0.5)
          .setTint(CONE_LOOK.color)
          .setDepth(1.68)
          .setVisible(false),
      );
    }
  }

  /** Adds the pool to the registry; called by the scene after every other pool exists. */
  registerPools(): void {
    registerPool({
      name: 'coneLooks',
      active: () => this.visibleCount,
      total: () => MAX_CONE_SKILLS,
    });
  }

  /** Draws (once) and remembers the fan texture for cones `angleDeg` wide. Allocates: pick time only. */
  prepareFan(angleDeg: number): void {
    if (this.fanKeys.has(angleDeg)) return;
    this.fanKeys.set(angleDeg, drawConeFanTexture(this.scene, angleDeg));
  }

  /**
   * Starts the look of the cone of slot `slot` at run-clock `nowMs`: pointing `aimDeg` degrees,
   * `rangePx` long, `angleDeg` wide in total (`prepareFan` ran for that angle), drawn as `style`.
   */
  start(
    slot: number,
    nowMs: number,
    aimDeg: number,
    rangePx: number,
    angleDeg: number,
    style: ConeLookStyle,
  ): void {
    this.startMs[slot] = nowMs;
    this.untilMs[slot] = nowMs + style.goneMs;
    this.goneMs[slot] = style.goneMs;
    this.sweeps[slot] = style.sweep;
    this.aimDeg[slot] = aimDeg;
    this.halfAngleDeg[slot] = angleDeg / 2;
    this.prepareFan(angleDeg);
    const reachScale = rangePx / CONE_LOOK.textureRadiusPx;
    this.fans[slot]!.setTexture(this.fanKeys.get(angleDeg)!)
      .setTint(style.color)
      .setAngle(aimDeg)
      .setScale(reachScale);
    this.streaks[slot]!.setTint(
      style.spearLook ? spearLookTint(style.streakColor, this.lookFlags) : style.streakColor,
    ).setScale(rangePx / LINE_ART.thrustWidth, LINE_ART.thrustThicknessScale);
  }

  /** Fades the fan, sweeps the streak and hides what is over; call once per frame. */
  update(nowMs: number): void {
    let visible = 0;
    for (let slot = 0; slot < MAX_CONE_SKILLS; slot++) {
      if (nowMs >= this.untilMs[slot]!) {
        this.fans[slot]!.setVisible(false);
        this.streaks[slot]!.setVisible(false);
        continue;
      }
      visible++;
      this.animate(slot, nowMs - this.startMs[slot]!);
    }
    this.visibleCount = visible;
  }

  /** Number of cone slots currently showing. */
  visibleLooks(): number {
    return this.visibleCount;
  }

  /** Hides everything and cancels the animations (the run ended, or a skill was swapped). */
  hide(): void {
    for (let slot = 0; slot < MAX_CONE_SKILLS; slot++) {
      this.untilMs[slot] = 0;
      this.fans[slot]!.setVisible(false);
      this.streaks[slot]!.setVisible(false);
    }
    this.visibleCount = 0;
  }

  /** Called from the scene's SHUTDOWN (plain images do not destroy themselves). */
  destroy(): void {
    for (let slot = 0; slot < MAX_CONE_SKILLS; slot++) {
      this.fans[slot]!.destroy();
      this.streaks[slot]!.destroy();
    }
  }

  /** Both images follow the player; the streak turns across the cone as the fan fades. */
  private animate(slot: number, elapsedMs: number): void {
    const sweep = this.sweeps[slot]! ? Math.min(elapsedMs / CONE_LOOK.sweepMs, 1) : 0.5;
    const alpha = fadeAlpha(elapsedMs, this.goneMs[slot]!);
    const half = this.halfAngleDeg[slot]!;
    this.fans[slot]!.setPosition(this.player.x, this.player.y)
      .setAlpha(CONE_LOOK.fanAlpha * alpha)
      .setVisible(true);
    this.streaks[slot]!.setPosition(this.player.x, this.player.y)
      .setAngle(this.aimDeg[slot]! - half + 2 * half * sweep)
      .setAlpha(alpha)
      .setVisible(true);
  }
}
