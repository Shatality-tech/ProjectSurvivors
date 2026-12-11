import Phaser from 'phaser';
import { CAST_LOOK, type SkillDef, type SkillId } from '../data/skills';
import { ELEMENT_PALETTE } from '../data/elements';
import type { Player } from '../player/Player';
import { registerPool } from '../shared/poolRegistry';
import { TEXTURE_KEYS } from '../shared/textureKeys';
import {
  callOutAlpha,
  callOutDue,
  callOutRise,
  callOutText,
  castCircleAlpha,
  castCircleScale,
  isCallOutShown,
  isCastCircleShown,
  usesCastCircle,
} from './rules/castLooks';

/**
 * Two looks that react to a skill firing, both drawn from one preallocated object: a brief
 * element-coloured ring under the player's feet for magic skills, and the skill name over the
 * player's head for skills flagged `callOut` (on every cast, but at least `callOutMinGapMs` after the
 * last skill call-out; the newest call-out replaces the visible one; it sits above a buff icon when
 * one shows). Looks only: no physics, no RNG. Ages count in run-clock ms from the `nowMs` a cast
 * reported, so a pause freezes both.
 */
export class CastLooks {
  private readonly circle: Phaser.GameObjects.Image;
  private readonly callOut: Phaser.GameObjects.Text;
  /** Run-clock time the circle's cast happened; NaN = none yet. */
  private circleStartMs = Number.NaN;
  /** Run-clock time the call-out was shown; NaN = none yet. */
  private callOutStartMs = Number.NaN;
  /** Run-clock time of the last skill call-out (NaN = none yet). */
  private lastCallMs = Number.NaN;
  /** Each skill's call-out text, built once in `onSkillAdded` so `onCast` allocates no string. */
  private readonly callOutTexts = new Map<SkillId, string>();
  /** While the run clock is before this, a stat call-out holds the text and skill call-outs skip. */
  private statCallOutUntilMs = 0;
  private circlesShown = 0;
  private callOutsShown = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    private readonly visibleIconTopY: () => number,
  ) {
    this.circle = scene.add
      .image(0, 0, TEXTURE_KEYS.castCircle)
      .setDepth(CAST_LOOK.circleDepth)
      .setVisible(false);
    this.callOut = scene.add
      .text(0, 0, '', {
        fontFamily: 'monospace',
        fontSize: `${CAST_LOOK.callOutFontPx}px`,
        color: CAST_LOOK.callOutColor,
        stroke: CAST_LOOK.callOutStroke,
        strokeThickness: CAST_LOOK.callOutStrokePx,
      })
      .setOrigin(0.5, 1)
      .setDepth(CAST_LOOK.callOutDepth)
      .setVisible(false);
  }

  /**
   * Adds the two objects to the pool registry. Called by the scene after every other pool exists,
   * so they come last in the registry and the order of the existing pools never changes.
   */
  registerPools(): void {
    registerPool({
      name: 'castCircle',
      active: () => (this.circle.visible ? 1 : 0),
      total: () => 1,
    });
    registerPool({
      name: 'callOut',
      active: () => (this.callOut.visible ? 1 : 0),
      total: () => 1,
    });
  }

  /** Builds a skill's call-out text once, so `onCast` never allocates a string or adds map keys. */
  onSkillAdded(def: SkillDef): void {
    this.callOutTexts.set(def.id, callOutText(def.name));
  }

  /**
   * A skill fired at `nowMs` (run-clock ms): restarts the circle for a magic skill, and shows the
   * call-out for a flagged skill whose gate is open (replacing any visible call-out).
   */
  onCast(def: SkillDef, nowMs: number): void {
    if (usesCastCircle(def.tags)) {
      this.circle.setTint(ELEMENT_PALETTE[def.tags.element].main);
      this.circleStartMs = nowMs;
      this.circlesShown++;
    }
    if (!def.callOut || nowMs < this.statCallOutUntilMs) return;
    if (!callOutDue(this.lastCallMs, nowMs, CAST_LOOK.callOutMinGapMs)) return;
    this.callOut.setText(this.callOutTexts.get(def.id) ?? '');
    this.callOutStartMs = nowMs;
    this.lastCallMs = nowMs;
    this.callOutsShown++;
  }

  /**
   * Shows `text` as the call-out at `nowMs` (the stat step call-out `STR 10!`, no per-skill gate).
   * It keeps the text for its whole life: skill call-outs fired meanwhile are skipped. Not counted
   * in `callOutCount` (that counts skill call-outs).
   */
  showText(text: string, nowMs: number): void {
    this.callOut.setText(text);
    this.callOutStartMs = nowMs;
    this.statCallOutUntilMs = nowMs + CAST_LOOK.callOutDurationMs;
  }

  /**
   * Shows a pickup's name as the call-out at `nowMs`. Counted in `shownCount`, but it sets no
   * stat-step lock, so skill call-outs may replace it right away.
   */
  showPickupText(text: string, nowMs: number): void {
    this.callOut.setText(text);
    this.callOutStartMs = nowMs;
    this.callOutsShown++;
  }

  /** Places, scales and fades both looks for run-clock time `nowMs`; hides one once over. No allocation. */
  update(nowMs: number): void {
    this.updateCircle(nowMs);
    this.updateCallOut(nowMs);
  }

  /** The run ended: hide both so nothing stays frozen on screen. */
  hideEffects(): void {
    this.circleStartMs = Number.NaN;
    this.callOutStartMs = Number.NaN;
    this.lastCallMs = Number.NaN;
    this.statCallOutUntilMs = 0;
    this.circle.setVisible(false);
    this.callOut.setVisible(false);
  }

  /** Called from the scene's SHUTDOWN (plain game objects do not destroy themselves). */
  destroy(): void {
    this.circle.destroy();
    this.callOut.destroy();
  }

  /** The circle's readout for the test API. */
  circleReadout(): {
    visible: boolean;
    x: number;
    y: number;
    tint: number;
    scale: number;
    alpha: number;
    shownCount: number;
  } {
    return {
      visible: this.circle.visible,
      x: this.circle.x,
      y: this.circle.y,
      tint: this.circle.tintTopLeft,
      scale: this.circle.scaleX,
      alpha: this.circle.alpha,
      shownCount: this.circlesShown,
    };
  }

  /** The call-out's readout for the test API (`playerTop` = the player sprite's top edge y). */
  callOutReadout(): {
    visible: boolean;
    text: string;
    x: number;
    bottomY: number;
    playerTop: number;
    alpha: number;
    shownCount: number;
  } {
    return {
      visible: this.callOut.visible,
      text: this.callOut.text,
      x: this.callOut.x,
      bottomY: this.callOut.y,
      playerTop: this.playerTop(),
      alpha: this.callOut.alpha,
      shownCount: this.callOutsShown,
    };
  }

  /** Number of call-outs shown this run (the bench reads it). */
  callOutCount(): number {
    return this.callOutsShown;
  }

  /** Y in px of the player at the bottom of its body (the player's feet). */
  feetY(): number {
    return (this.player.body as Phaser.Physics.Arcade.Body).bottom;
  }

  private updateCircle(nowMs: number): void {
    const ageMs = nowMs - this.circleStartMs;
    if (!isCastCircleShown(ageMs, CAST_LOOK)) {
      this.circle.setVisible(false);
      return;
    }
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    this.circle
      .setPosition(body.center.x, body.bottom)
      .setScale(castCircleScale(ageMs, CAST_LOOK))
      .setAlpha(castCircleAlpha(ageMs, CAST_LOOK))
      .setVisible(true);
  }

  private updateCallOut(nowMs: number): void {
    const ageMs = nowMs - this.callOutStartMs;
    if (!isCallOutShown(ageMs, CAST_LOOK)) {
      this.callOut.setVisible(false);
      return;
    }
    // A buff icon (Endure's shield) over the head would be covered, so the text goes above it.
    const iconTopY = this.visibleIconTopY();
    const anchorY = Number.isNaN(iconTopY) ? this.playerTop() : iconTopY;
    const bottomY = anchorY - CAST_LOOK.callOutGapPx - callOutRise(ageMs, CAST_LOOK);
    // Whole pixels and this frame's body position: the sprite's x / y are written back only on
    // POST_UPDATE, after this runs, so they lag a frame behind the camera and the text would smear.
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    this.callOut
      .setPosition(Math.round(body.center.x), Math.round(bottomY))
      .setAlpha(callOutAlpha(ageMs, CAST_LOOK))
      .setVisible(true);
  }

  /** Top of the player sprite this frame, from the body (centred on the sprite), not the lagging sprite y. */
  private playerTop(): number {
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    return body.center.y - this.player.displayHeight * this.player.originY;
  }
}
