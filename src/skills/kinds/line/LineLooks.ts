import Phaser from 'phaser';
import { LINE_ART } from '../../../data/art';
import { PHANTOM_LOOK } from '../../../data/skillLooks';
import { LINE_LOOK, MAX_LINE_SKILLS, MAX_LINE_THRUSTS } from '../../../data/skills';
import { registerPool } from '../../../shared/poolRegistry';
import { TEXTURE_KEYS } from '../../../shared/textureKeys';
import { fadeAlpha, outAndBackFraction } from '../../rules/skillLooks';

/** What `LineLooks.start` needs to draw one thrust. All numbers in px / degrees. */
export interface LineLookSpec {
  /** True for the blade wave (Sonic Wave), false for the spear thrust streak. */
  readonly isWave: boolean;
  /** True for Phantom Thrust's streak: it shoots out, then shrinks back toward the player. */
  readonly isPhantom: boolean;
  readonly color: number;
  readonly fromX: number;
  readonly fromY: number;
  readonly toX: number;
  readonly toY: number;
  readonly angleDeg: number;
  /** Full width of the line (the wave crescent is scaled to it). */
  readonly widthPx: number;
}

/**
 * The looks of the line kind: preallocated images, `MAX_LINE_THRUSTS` per line slot. A spear
 * thrust is a silver streak shooting out from the player (growing over `thrustGrowMs`, gone by
 * `thrustGoneMs`); a blade wave is a crescent travelling from the player to the line end over
 * `waveTravelMs`, gone by `waveGoneMs`. Looks only: no bodies, no RNG, run clock only, so a pause
 * freezes them. The pool `lineLooks` counts the visible images.
 */
export class LineLooks {
  private readonly images: Phaser.GameObjects.Image[] = [];
  /** Run-clock time each image started; indexed like `images`. */
  private readonly startMs = new Float64Array(MAX_LINE_SKILLS * MAX_LINE_THRUSTS);
  /** Run-clock time until which each image shows; 0 = hidden. */
  private readonly untilMs = new Float64Array(MAX_LINE_SKILLS * MAX_LINE_THRUSTS);
  private readonly isWave = new Uint8Array(MAX_LINE_SKILLS * MAX_LINE_THRUSTS);
  private readonly isPhantom = new Uint8Array(MAX_LINE_SKILLS * MAX_LINE_THRUSTS);
  private readonly fromX = new Float64Array(MAX_LINE_SKILLS * MAX_LINE_THRUSTS);
  private readonly fromY = new Float64Array(MAX_LINE_SKILLS * MAX_LINE_THRUSTS);
  private readonly toX = new Float64Array(MAX_LINE_SKILLS * MAX_LINE_THRUSTS);
  private readonly toY = new Float64Array(MAX_LINE_SKILLS * MAX_LINE_THRUSTS);
  private readonly fullScaleX = new Float64Array(MAX_LINE_SKILLS * MAX_LINE_THRUSTS);
  private visibleCount = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly player: { readonly x: number; readonly y: number },
  ) {
    for (let index = 0; index < MAX_LINE_SKILLS * MAX_LINE_THRUSTS; index++) {
      // Above the strike looks (1.6 / 1.65) so a thrust is never hidden behind a flash.
      this.images.push(
        scene.add.image(0, 0, TEXTURE_KEYS.lineThrust).setDepth(1.7).setVisible(false),
      );
    }
    registerPool({
      name: 'lineLooks',
      active: () => this.visibleCount,
      total: () => MAX_LINE_SKILLS * MAX_LINE_THRUSTS,
    });
  }

  /** Starts the look of thrust `thrust` of line slot `slot` at run-clock time `nowMs`. */
  start(slot: number, thrust: number, nowMs: number, spec: LineLookSpec): void {
    const index = slot * MAX_LINE_THRUSTS + thrust;
    const image = this.images[index]!;
    this.startMs[index] = nowMs;
    this.isWave[index] = spec.isWave ? 1 : 0;
    this.isPhantom[index] = spec.isPhantom ? 1 : 0;
    this.fromX[index] = spec.fromX;
    this.fromY[index] = spec.fromY;
    this.toX[index] = spec.toX;
    this.toY[index] = spec.toY;
    if (spec.isWave) {
      this.untilMs[index] = nowMs + LINE_LOOK.waveGoneMs;
      image
        .setTexture(TEXTURE_KEYS.lineWave)
        .setOrigin(0.5, 0.5)
        .setScale(1, (spec.widthPx * LINE_LOOK.waveHeightPerWidth) / LINE_ART.waveHeight);
    } else {
      const lengthPx = Math.hypot(spec.toX - spec.fromX, spec.toY - spec.fromY);
      this.fullScaleX[index] = lengthPx / LINE_ART.thrustWidth;
      this.untilMs[index] =
        nowMs +
        (spec.isPhantom ? PHANTOM_LOOK.growMs + PHANTOM_LOOK.shrinkMs : LINE_LOOK.thrustGoneMs);
      image
        .setTexture(TEXTURE_KEYS.lineThrust)
        // The texture's wide base is at its left edge: it stays at the player while the tip shoots out.
        .setOrigin(0, 0.5)
        .setScale(0, LINE_ART.thrustThicknessScale);
    }
    image.setTint(spec.color).setAngle(spec.angleDeg).setPosition(spec.fromX, spec.fromY);
  }

  /** Grows or moves, fades and hides every look; call once per frame. Also recounts the visible ones. */
  update(nowMs: number): void {
    let visible = 0;
    for (let index = 0; index < this.images.length; index++) {
      const image = this.images[index]!;
      if (nowMs >= this.untilMs[index]!) {
        image.setVisible(false);
        continue;
      }
      visible++;
      const elapsedMs = nowMs - this.startMs[index]!;
      if (this.isWave[index] === 1) {
        const travel = Math.min(elapsedMs / LINE_LOOK.waveTravelMs, 1);
        image.setPosition(
          this.fromX[index]! + (this.toX[index]! - this.fromX[index]!) * travel,
          this.fromY[index]! + (this.toY[index]! - this.fromY[index]!) * travel,
        );
        image.setAlpha(fadeAlpha(elapsedMs, LINE_LOOK.waveGoneMs));
      } else {
        // The streak's base follows the player; the tip direction was fixed at the cast.
        image.setPosition(this.player.x, this.player.y);
        if (this.isPhantom[index] === 1) {
          const length = outAndBackFraction(elapsedMs, PHANTOM_LOOK.growMs, PHANTOM_LOOK.shrinkMs);
          image.setScale(this.fullScaleX[index]! * length, LINE_ART.thrustThicknessScale);
          image.setAlpha(1);
        } else {
          const grow = Math.min(elapsedMs / LINE_LOOK.thrustGrowMs, 1);
          image.setScale(this.fullScaleX[index]! * grow, LINE_ART.thrustThicknessScale);
          image.setAlpha(fadeAlpha(elapsedMs, LINE_LOOK.thrustGoneMs));
        }
      }
      image.setVisible(true);
    }
    this.visibleCount = visible;
  }

  /** Number of looks currently showing. */
  visibleLooks(): number {
    return this.visibleCount;
  }

  /** Hides everything and cancels the animations (the run ended, or a skill was swapped). */
  hide(): void {
    for (let index = 0; index < this.images.length; index++) {
      this.untilMs[index] = 0;
      this.images[index]!.setVisible(false);
    }
    this.visibleCount = 0;
  }

  /** Called from the scene's SHUTDOWN (plain images do not destroy themselves). */
  destroy(): void {
    for (const image of this.images) image.destroy();
  }
}
