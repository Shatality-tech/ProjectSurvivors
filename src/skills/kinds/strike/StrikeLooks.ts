import Phaser from 'phaser';
import { STRIKE_LOOK_ART } from '../../../data/art';
import {
  MAX_STRIKE_SKILLS,
  STRIKE_SLASH_MS,
  STRIKE_SWING_MS,
  STRIKE_SWING_OFFSET_PX,
  STRIKE_SWING_SWEEP_DEG,
} from '../../../data/skills';
import type { Player } from '../../../player/Player';
import { registerPool } from '../../../shared/poolRegistry';
import { TEXTURE_KEYS } from '../../../shared/textureKeys';
import { fadeAlpha, swingAngleDeg } from '../../rules/skillLooks';

/** Where and how a strike landed, for its looks. One object owned by the caller, refilled per strike. */
export interface StrikeAim {
  /** Direction from the player to the target, degrees. */
  angleDeg: number;
  targetX: number;
  targetY: number;
  /** Splash radius in px: the slash is drawn at the splash diameter. */
  splashRadius: number;
}

/**
 * The looks of Bash's strikes, one pair of images per strike slot: a sword swinging at the player
 * across the strike direction, and slash streaks at the target that fade out. Looks only: no
 * physics bodies, no RNG; everything runs on the run clock, so a pause freezes it. Images are
 * preallocated; the pools `strikeSwings` and `strikeSlashes` count the visible ones.
 */
export class StrikeLooks {
  private readonly swords: Phaser.GameObjects.Image[] = [];
  private readonly slashes: Phaser.GameObjects.Image[] = [];
  /** Run-clock time each slot's last strike happened. */
  private readonly strikeStartMs = new Float64Array(MAX_STRIKE_SKILLS);
  /** Direction from the player to the target of each slot's last strike, degrees. */
  private readonly strikeAngleDeg = new Float64Array(MAX_STRIKE_SKILLS);
  /** Run-clock time until which each sword / slash shows; 0 = hidden. */
  private readonly swingUntilMs = new Float64Array(MAX_STRIKE_SKILLS);
  private readonly slashUntilMs = new Float64Array(MAX_STRIKE_SKILLS);
  /** The sword's current angle per slot, degrees (for `state()`). */
  private readonly swingAngles = new Float64Array(MAX_STRIKE_SKILLS);
  /** The slot of the latest strike; -1 before the first. */
  private latestSlot = -1;
  private visibleSwingCount = 0;
  private visibleSlashCount = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
  ) {
    for (let slot = 0; slot < MAX_STRIKE_SKILLS; slot++) {
      // Both above the impact starburst (depth 1.5); the slash on top so it stays readable.
      this.swords.push(
        scene.add.image(0, 0, TEXTURE_KEYS.strikeSword).setDepth(1.6).setVisible(false),
      );
      this.slashes.push(
        scene.add
          .image(0, 0, TEXTURE_KEYS.strikeSlash)
          .setDepth(1.65)
          .setTint(STRIKE_LOOK_ART.slashTint)
          .setVisible(false),
      );
    }
    registerPool({
      name: 'strikeSwings',
      active: () => this.visibleSwingCount,
      total: () => MAX_STRIKE_SKILLS,
    });
    registerPool({
      name: 'strikeSlashes',
      active: () => this.visibleSlashCount,
      total: () => MAX_STRIKE_SKILLS,
    });
  }

  /** Starts the swing and the slash of a strike in `slot` at run-clock time `nowMs`. */
  start(slot: number, nowMs: number, aim: StrikeAim): void {
    this.latestSlot = slot;
    this.strikeStartMs[slot] = nowMs;
    this.strikeAngleDeg[slot] = aim.angleDeg;
    this.swingUntilMs[slot] = nowMs + STRIKE_SWING_MS;
    this.slashUntilMs[slot] = nowMs + STRIKE_SLASH_MS;
    this.slashes[slot]!.setPosition(aim.targetX, aim.targetY)
      .setAngle(aim.angleDeg + 90)
      .setScale((2 * aim.splashRadius) / STRIKE_LOOK_ART.slashSize);
  }

  /** Moves the sword, fades the slash and hides what is over; call once per frame per slot. */
  update(slot: number, nowMs: number): void {
    this.updateSword(slot, nowMs);
    this.updateSlash(slot, nowMs);
  }

  /** Recounts the visible swords and slashes for the pool entries. */
  refreshCounts(nowMs: number): void {
    let swingCount = 0;
    let slashCount = 0;
    for (let slot = 0; slot < MAX_STRIKE_SKILLS; slot++) {
      if (nowMs < this.swingUntilMs[slot]!) swingCount++;
      if (nowMs < this.slashUntilMs[slot]!) slashCount++;
    }
    this.visibleSwingCount = swingCount;
    this.visibleSlashCount = slashCount;
  }

  /** Hides everything and cancels the animations (the run ended). */
  hide(): void {
    for (let slot = 0; slot < MAX_STRIKE_SKILLS; slot++) {
      this.swingUntilMs[slot] = 0;
      this.slashUntilMs[slot] = 0;
      this.swords[slot]!.setVisible(false);
      this.slashes[slot]!.setVisible(false);
    }
    this.visibleSwingCount = 0;
    this.visibleSlashCount = 0;
  }

  /** Called from the scene's SHUTDOWN (plain images do not destroy themselves). */
  destroy(): void {
    for (let slot = 0; slot < MAX_STRIKE_SKILLS; slot++) {
      this.swords[slot]!.destroy();
      this.slashes[slot]!.destroy();
    }
  }

  /** True while the sword of the latest strike shows. */
  get swingVisible(): boolean {
    return this.latestSlot >= 0 && this.swords[this.latestSlot]!.visible;
  }

  /** Angle in degrees of the latest strike's sword (its last angle once hidden). */
  get swingAngle(): number {
    return this.latestSlot >= 0 ? this.swingAngles[this.latestSlot]! : 0;
  }

  /** True while the slash streaks of the latest strike show. */
  get slashVisible(): boolean {
    return this.latestSlot >= 0 && this.slashes[this.latestSlot]!.visible;
  }

  /** Position in px of the latest strike's slash. */
  get slashX(): number {
    return this.latestSlot >= 0 ? this.slashes[this.latestSlot]!.x : 0;
  }

  get slashY(): number {
    return this.latestSlot >= 0 ? this.slashes[this.latestSlot]!.y : 0;
  }

  /** Rotation in degrees of the latest strike's slash (strike direction + 90). */
  get slashAngle(): number {
    return this.latestSlot >= 0 ? this.slashes[this.latestSlot]!.angle : 0;
  }

  /** Alpha of the latest strike's slash. */
  get slashAlpha(): number {
    return this.latestSlot >= 0 ? this.slashes[this.latestSlot]!.alpha : 0;
  }

  /** Tint colour of the slash streaks. */
  get slashTint(): number {
    return this.slashes[0]!.tintTopLeft;
  }

  /** Places the sword on the player at its swing angle, blade pointing out; hides it when over. */
  private updateSword(slot: number, nowMs: number): void {
    const sword = this.swords[slot]!;
    if (nowMs >= this.swingUntilMs[slot]!) {
      sword.setVisible(false);
      return;
    }
    const angleDeg = swingAngleDeg(
      this.strikeAngleDeg[slot]!,
      nowMs - this.strikeStartMs[slot]!,
      STRIKE_SWING_MS,
      STRIKE_SWING_SWEEP_DEG,
    );
    this.swingAngles[slot] = angleDeg;
    const angleRadians = Phaser.Math.DegToRad(angleDeg);
    sword
      .setPosition(
        this.player.x + Math.cos(angleRadians) * STRIKE_SWING_OFFSET_PX,
        this.player.y + Math.sin(angleRadians) * STRIKE_SWING_OFFSET_PX,
      )
      // The tile's blade points up, so a quarter turn makes it point along the angle.
      .setAngle(angleDeg + 90)
      .setVisible(true);
  }

  /** Fades the slash streaks over `STRIKE_SLASH_MS`; hides them when it is over. */
  private updateSlash(slot: number, nowMs: number): void {
    const slash = this.slashes[slot]!;
    if (nowMs >= this.slashUntilMs[slot]!) {
      slash.setVisible(false);
      return;
    }
    slash.setAlpha(fadeAlpha(nowMs - this.strikeStartMs[slot]!, STRIKE_SLASH_MS)).setVisible(true);
  }
}
