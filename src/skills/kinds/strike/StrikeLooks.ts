import Phaser from 'phaser';
import { LINE_ART, STRIKE_LOOK_ART } from '../../../data/art';
import {
  MAX_STRIKE_SKILLS,
  STRIKE_CHOP_END_RISE_PX,
  STRIKE_CHOP_MS,
  STRIKE_CHOP_START_RISE_PX,
  STRIKE_SLASH_MS,
  STRIKE_SWING_MS,
  STRIKE_SWING_OFFSET_PX,
  STRIKE_SWING_SWEEP_DEG,
  LINE_LOOK,
} from '../../../data/skills';
import type { Player } from '../../../player/Player';
import { registerPool } from '../../../shared/poolRegistry';
import { TEXTURE_KEYS } from '../../../shared/textureKeys';
import { chopRisePx, fadeAlpha, swingAngleDeg } from '../../rules/skillLooks';
import { StrikeEvolutionLooks } from './StrikeEvolutionLooks';

/** The weapon a strike shows: a sword swing, an overhead chop, a spear jab, or an evolution's own look. */
export type StrikeWeaponLook = 'sword' | 'chop' | 'jab' | 'drill' | 'flurry';

/** Where and how a strike landed, for its looks. One object owned by the caller, refilled per strike. */
export interface StrikeAim {
  /** Direction from the player to the target, degrees. */
  angleDeg: number;
  targetX: number;
  targetY: number;
  /** Splash radius in px: the slash is drawn at the splash diameter (at least `STRIKE_MIN_LOOK_PX`). */
  splashRadius: number;
  /** `chop` (Bash) drops the sword onto the target instead of swinging; `jab` (a spear strike, Clashing Spiral) replaces the sword swing; `drill` and `flurry` replace both. */
  weapon: StrikeWeaponLook;
  /** Skill colour, tints the jab. */
  color: number;
  /** Tint of the impact flash (white = none) and of the slash streaks. */
  flashTint: number;
  slashTint: number;
  /** Tint of the sword image (Bash's chop, a sword swing): the flash tint, or Aura Blade's blue. */
  swordTint: number;
  /** Tint of the spear jab: the skill colour, or Enchant Blade's violet. */
  jabTint: number;
  /** Multiplies the size of the flash and the slash (1 = the splash diameter). */
  sizeScale: number;
}

/**
 * The looks of the strikes, one pair of images per strike slot: Bash's sword chops down onto the
 * target from above; Bowling Bash's and Storm Blast's sword swings at the player across the
 * strike direction (a spear strike shows a short thrust jab from the player to the target
 * instead), and slash streaks at the target that fade out. Looks only: no
 * physics bodies, no RNG; everything runs on the run clock, so a pause freezes it. Images are
 * preallocated; the pools `strikeSwings` and `strikeSlashes` count the visible ones.
 */
export class StrikeLooks {
  private readonly swords: Phaser.GameObjects.Image[] = [];
  private readonly slashes: Phaser.GameObjects.Image[] = [];
  /** The drill and flurry looks of the spear evolutions. */
  private readonly evolutionLooks: StrikeEvolutionLooks;
  /** Spear jab per slot: the `lineThrust` streak from the player to the target. */
  private readonly jabs: Phaser.GameObjects.Image[] = [];
  private readonly jabUntilMs = new Float64Array(MAX_STRIKE_SKILLS);
  private visibleJabCount = 0;
  /** Scale of each jab at full length (target distance / texture width). */
  private readonly jabFullScaleX = new Float64Array(MAX_STRIKE_SKILLS);
  /** Run-clock time each slot's last strike happened. */
  private readonly strikeStartMs = new Float64Array(MAX_STRIKE_SKILLS);
  /** Direction from the player to the target of each slot's last strike, degrees. */
  private readonly strikeAngleDeg = new Float64Array(MAX_STRIKE_SKILLS);
  /** Run-clock time until which each sword / slash shows; 0 = hidden. */
  private readonly swingUntilMs = new Float64Array(MAX_STRIKE_SKILLS);
  private readonly slashUntilMs = new Float64Array(MAX_STRIKE_SKILLS);
  /** The sword's current angle per slot, degrees (for `state()`). */
  private readonly swingAngles = new Float64Array(MAX_STRIKE_SKILLS);
  /** Run-clock time until which each slot's sword is chopping (Bash); 0 = not. */
  private readonly chopUntilMs = new Float64Array(MAX_STRIKE_SKILLS);
  /** The target each slot's chop falls on, px. */
  private readonly chopTargetX = new Float64Array(MAX_STRIKE_SKILLS);
  private readonly chopTargetY = new Float64Array(MAX_STRIKE_SKILLS);
  /** 1 when the slot's last strike chopped rather than swung. */
  private readonly isChop = new Uint8Array(MAX_STRIKE_SKILLS);
  /** The slot of the latest strike; -1 before the first. */
  private latestSlot = -1;
  private visibleSwingCount = 0;
  private visibleSlashCount = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
  ) {
    this.evolutionLooks = new StrikeEvolutionLooks(scene, player);
    for (let slot = 0; slot < MAX_STRIKE_SKILLS; slot++) {
      // Both above the impact starburst (depth 1.5); the slash on top so it stays readable.
      this.swords.push(
        scene.add.image(0, 0, TEXTURE_KEYS.strikeSword).setDepth(1.6).setVisible(false),
      );
      this.jabs.push(
        scene.add
          .image(0, 0, TEXTURE_KEYS.lineThrust)
          .setOrigin(0, 0.5)
          .setDepth(1.6)
          .setVisible(false),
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
    // Registered after the existing strike pools, so pool order is unchanged for them.
    registerPool({
      name: 'strikeJabs',
      active: () => this.visibleJabCount,
      total: () => MAX_STRIKE_SKILLS,
    });
  }

  /** Adds the evolution looks' pools to the registry; called after every other kind module's pools, before the cast looks (which stay the last two). */
  registerPools(): void {
    this.evolutionLooks.registerPools();
  }

  /** Starts the swing and the slash of a strike in `slot` at run-clock time `nowMs`. */
  start(slot: number, nowMs: number, aim: StrikeAim): void {
    this.latestSlot = slot;
    this.strikeStartMs[slot] = nowMs;
    this.strikeAngleDeg[slot] = aim.angleDeg;
    const isJab = aim.weapon === 'jab';
    // A spear strike jabs instead of swinging the sword; an evolution shows its own look.
    this.swingUntilMs[slot] = aim.weapon === 'sword' ? nowMs + STRIKE_SWING_MS : 0;
    // Bash chops with the same sword image: it drops onto the target instead of swinging.
    const isChop = aim.weapon === 'chop';
    this.isChop[slot] = isChop ? 1 : 0;
    this.chopUntilMs[slot] = isChop ? nowMs + STRIKE_CHOP_MS : 0;
    this.chopTargetX[slot] = aim.targetX;
    this.chopTargetY[slot] = aim.targetY;
    this.swords[slot]!.setTint(aim.swordTint).setScale(aim.sizeScale);
    this.slashUntilMs[slot] = nowMs + STRIKE_SLASH_MS;
    this.jabUntilMs[slot] = isJab ? nowMs + LINE_LOOK.thrustGoneMs : 0;
    if (aim.weapon === 'drill') this.evolutionLooks.startDrill(slot, nowMs, aim);
    if (aim.weapon === 'flurry') this.evolutionLooks.startFlurry(slot, nowMs, aim, aim.color);
    if (isJab) {
      const distance = Math.hypot(aim.targetX - this.player.x, aim.targetY - this.player.y);
      this.jabFullScaleX[slot] = distance / LINE_ART.thrustWidth;
      this.jabs[slot]!.setPosition(this.player.x, this.player.y)
        .setAngle(aim.angleDeg)
        .setTint(aim.jabTint)
        .setScale(0, LINE_ART.thrustThicknessScale);
    }
    this.slashes[slot]!.setPosition(aim.targetX, aim.targetY)
      .setAngle(aim.angleDeg + 90)
      .setTint(aim.slashTint)
      .setScale((2 * aim.splashRadius * aim.sizeScale) / STRIKE_LOOK_ART.slashSize);
  }

  /** Moves the sword, fades the slash and hides what is over; call once per frame per slot. */
  update(slot: number, nowMs: number): void {
    this.updateSword(slot, nowMs);
    this.updateChop(slot, nowMs);
    this.updateJab(slot, nowMs);
    this.updateSlash(slot, nowMs);
    this.evolutionLooks.update(slot, nowMs);
  }

  /** Recounts the visible swords and slashes for the pool entries. */
  refreshCounts(nowMs: number): void {
    let swingCount = 0;
    let slashCount = 0;
    let jabCount = 0;
    for (let slot = 0; slot < MAX_STRIKE_SKILLS; slot++) {
      if (nowMs < this.jabUntilMs[slot]!) jabCount++;
      if (nowMs < this.swingUntilMs[slot]! || nowMs < this.chopUntilMs[slot]!) swingCount++;
      if (nowMs < this.slashUntilMs[slot]!) slashCount++;
    }
    this.visibleSwingCount = swingCount;
    this.visibleSlashCount = slashCount;
    this.visibleJabCount = jabCount;
    this.evolutionLooks.refreshCounts(nowMs);
  }

  /** Hides everything and cancels the animations (the run ended). */
  hide(): void {
    for (let slot = 0; slot < MAX_STRIKE_SKILLS; slot++) {
      this.swingUntilMs[slot] = 0;
      this.chopUntilMs[slot] = 0;
      this.slashUntilMs[slot] = 0;
      this.jabUntilMs[slot] = 0;
      this.jabs[slot]!.setVisible(false);
      this.swords[slot]!.setVisible(false);
      this.slashes[slot]!.setVisible(false);
    }
    this.visibleSwingCount = 0;
    this.visibleSlashCount = 0;
    this.visibleJabCount = 0;
    this.evolutionLooks.hide();
  }

  /** Called from the scene's SHUTDOWN (plain images do not destroy themselves). */
  destroy(): void {
    for (let slot = 0; slot < MAX_STRIKE_SKILLS; slot++) {
      this.swords[slot]!.destroy();
      this.jabs[slot]!.destroy();
      this.slashes[slot]!.destroy();
    }
    this.evolutionLooks.destroy();
  }

  /** True while the sword of the latest strike swings at the player (false while it chops). */
  get swingVisible(): boolean {
    return (
      this.latestSlot >= 0 &&
      this.isChop[this.latestSlot] === 0 &&
      this.swords[this.latestSlot]!.visible
    );
  }

  /** True while the latest strike's sword chops down onto its target. */
  get chopVisible(): boolean {
    return (
      this.latestSlot >= 0 &&
      this.isChop[this.latestSlot] === 1 &&
      this.swords[this.latestSlot]!.visible
    );
  }

  /** X in px of the latest strike's chop sword; 0 unless the latest strike chopped. */
  get chopX(): number {
    return this.isLatestChop() ? this.swords[this.latestSlot]!.x : 0;
  }

  /** Y in px of the latest strike's chop sword; 0 unless the latest strike chopped. */
  get chopY(): number {
    return this.isLatestChop() ? this.swords[this.latestSlot]!.y : 0;
  }

  /** Rotation in degrees of the chop sword (180: blade down); 0 unless the latest strike chopped. */
  get chopAngle(): number {
    return this.isLatestChop() ? this.swords[this.latestSlot]!.angle : 0;
  }

  /** True when the latest strike was a chop. */
  private isLatestChop(): boolean {
    return this.latestSlot >= 0 && this.isChop[this.latestSlot] === 1;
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

  /** Tint colour of the latest strike's slash streaks (slot 0's before the first strike). */
  get slashTint(): number {
    return this.slashes[Math.max(this.latestSlot, 0)]!.tintTopLeft;
  }

  /** Tint colour of the latest strike's sword image; null before the first strike. */
  get swordTint(): number | null {
    return this.latestSlot >= 0 ? this.swords[this.latestSlot]!.tintTopLeft : null;
  }

  /** Places the sword on the player at its swing angle, blade pointing out; hides it when over. */
  private updateSword(slot: number, nowMs: number): void {
    // A chopping slot's sword belongs to updateChop.
    if (this.isChop[slot] === 1) return;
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

  /** Drops the sword from above onto the target over `STRIKE_CHOP_MS`, blade down; hides it when over. */
  private updateChop(slot: number, nowMs: number): void {
    if (this.isChop[slot] === 0) return;
    const sword = this.swords[slot]!;
    if (nowMs >= this.chopUntilMs[slot]!) {
      sword.setVisible(false);
      return;
    }
    const risePx = chopRisePx(
      nowMs - this.strikeStartMs[slot]!,
      STRIKE_CHOP_MS,
      STRIKE_CHOP_START_RISE_PX,
      STRIKE_CHOP_END_RISE_PX,
    );
    // The tile's blade points up, so a half turn makes it point down.
    sword
      .setPosition(this.chopTargetX[slot], this.chopTargetY[slot]! - risePx)
      .setAngle(180)
      .setVisible(true);
  }

  /** Grows the spear jab to the target over `thrustGrowMs`, fades it by `thrustGoneMs`; hides it when over. */
  private updateJab(slot: number, nowMs: number): void {
    const jab = this.jabs[slot]!;
    if (nowMs >= this.jabUntilMs[slot]!) {
      jab.setVisible(false);
      return;
    }
    const elapsedMs = nowMs - this.strikeStartMs[slot]!;
    const grow = Math.min(elapsedMs / LINE_LOOK.thrustGrowMs, 1);
    // The base follows the player; the angle and length were fixed at the strike.
    jab
      .setPosition(this.player.x, this.player.y)
      .setScale(this.jabFullScaleX[slot]! * grow, LINE_ART.thrustThicknessScale)
      .setAlpha(fadeAlpha(elapsedMs, LINE_LOOK.thrustGoneMs))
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
