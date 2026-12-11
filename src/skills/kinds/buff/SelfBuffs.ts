import Phaser from 'phaser';
import {
  BUFF_AURA,
  MAX_BUFF_SKILLS,
  SKILLS,
  type SkillDef,
  type SkillId,
} from '../../../data/skills';
import type { EnemySystem } from '../../../enemies/EnemySystem';
import type { Player } from '../../../player/Player';
import { isSkillEnabled } from '../../../run/runOverrides';
import { BUFF_AURA_TEXTURE_KEYS, BUFF_ICON_TEXTURE_KEYS } from '../../../shared/textureKeys';
import { contactMultiplier } from '../../rules/skillEffects';
import { pulseScale } from '../../rules/skillLooks';
import { removeSlot } from '../../rules/slotArrays';
import type { OwnedSkill } from '../../SkillLoadout';
import type { SkillCastCallback, SkillHooks, SkillKindBehaviour } from '../skillKind';
import { BuffPulses } from './BuffPulses';

/** What `SelfBuffs` calls back into: the cast report and the loadout's active bonus (Frenzy's). */
export interface SelfBuffCallbacks {
  /** A buff just started. */
  readonly onCast: SkillCastCallback;
  /** True while the loadout's active bonus is on. */
  readonly isActiveBonusOn: () => boolean;
  /** Turns the loadout's active bonus on or off. */
  readonly setActiveBonus: (on: boolean) => void;
}

/**
 * The buff kind (Endure, Frenzy): each owned buff skill starts either on the first contact hit that
 * lands while its cooldown is ready (`contactHit`, Endure) or on its own cooldown (`timer`,
 * Frenzy), then cuts every contact hit for its duration. A timer buff may also grant an active
 * bonus to the other skills and pulse a status on nearby enemies (`BuffPulses`). Buff skills also
 * lengthen the player's hit window from their `invulnerabilityFromLevel` on. Auras are
 * preallocated, one per buff slot; a skill finds its slot by id. Times are run-clock ms.
 */
export class SelfBuffs implements SkillKindBehaviour {
  private readonly auras: Phaser.GameObjects.Image[] = [];
  /** The icon over the player's head while each buff is active (origin at its bottom centre). */
  private readonly icons: Phaser.GameObjects.Image[] = [];
  /** The skill each slot belongs to, in the order its slot was given out. */
  private readonly slotSkills: SkillId[] = [];
  /** Run-clock time each buff ends; kept after it ended (0 = never started). */
  private readonly activeUntilMs = new Float64Array(MAX_BUFF_SKILLS);
  /** Run-clock time each buff last started: the pulse runs from it (a level-up mid-buff can't jump it). */
  private readonly activeSinceMs = new Float64Array(MAX_BUFF_SKILLS);
  /** Ms each slot adds to the player's hit window at its current level. */
  private readonly invulnerabilityAddMs = new Float64Array(MAX_BUFF_SKILLS);
  /**
   * Hit window ms of buff skills that left the loadout (Endure after the Frenzy union): a buff's
   * bonus lasts for the rest of the run.
   */
  private keptWindowBonusMs = 0;
  private readonly pulses: BuffPulses;

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    enemies: EnemySystem,
    private readonly hooks: SkillHooks,
    private readonly callbacks: SelfBuffCallbacks,
  ) {
    for (let slot = 0; slot < MAX_BUFF_SKILLS; slot++) {
      // Any generated aura texture will do: `onSkillAdded` sets the slot's own.
      this.auras.push(
        scene.add.image(0, 0, BUFF_AURA_TEXTURE_KEYS.endure).setDepth(0.9).setVisible(false),
      );
      this.icons.push(
        scene.add
          .image(0, 0, BUFF_ICON_TEXTURE_KEYS.endure)
          .setOrigin(0.5, 1)
          .setDepth(1.1)
          .setVisible(false),
      );
    }
    this.pulses = new BuffPulses(scene, player, enemies, hooks);
  }

  /** Adds the pulse ring pool to the registry; called by the scene after every other pool exists. */
  registerPools(): void {
    this.pulses.registerPools();
  }

  updateBeforePhysics(): void {
    // Contact-hit buffs start in the contact callback (see onContactHit); timer buffs in updateTimers.
  }

  /**
   * Starts the timer buffs whose cooldown is ready, keeps the loadout's active bonus in step with
   * the buffs that are active, and fires the pulses that are due. Called by `SkillSystem` before
   * every kind runs, so a bonus, cut and first pulse are in place for every kind on the buff's
   * start frame and gone on its end frame. A timer buff needs a ticked frame, an enabled skill and
   * a run that has not ended, but no enemy. No allocation.
   */
  updateTimers(skills: readonly OwnedSkill[], tickedFrames: number, nowMs: number): void {
    if (this.hooks.isRunEnded()) return;
    let anyActiveBonus = false;
    for (let i = 0; i < skills.length; i++) {
      const skill = skills[i]!;
      const buff = skill.def.selfBuff;
      if (skill.def.kind !== 'buff' || buff === null || buff.trigger !== 'timer') continue;
      const slot = this.slotSkills.indexOf(skill.def.id);
      if (tickedFrames > 0 && isSkillEnabled(skill.def.id) && skill.cooldown.tryFire(nowMs)) {
        this.start(slot, skill, nowMs);
      }
      const untilMs = this.activeUntilMs[slot]!;
      if (nowMs >= untilMs) continue;
      if (buff.activeBonus !== null) anyActiveBonus = true;
      this.pulses.firePulsesDue(slot, skill.def, nowMs);
    }
    // Recomputed every frame from the active windows, so nothing cached can drift out of step.
    if (anyActiveBonus !== this.callbacks.isActiveBonusOn()) {
      this.callbacks.setActiveBonus(anyActiveBonus);
    }
  }

  /**
   * Keeps each aura (pulsing on the run clock) and icon on the player while its buff lasts, hides
   * them otherwise, and animates the pulse rings. No allocation.
   */
  updateAfterPhysics(skills: readonly OwnedSkill[], _tickedFrames: number, nowMs: number): void {
    // A boss kill earlier in this frame ended the run and hid the looks: do not show them again.
    if (this.hooks.isRunEnded()) return;
    for (let i = 0; i < skills.length; i++) {
      if (skills[i]!.def.kind !== 'buff') continue;
      const slot = this.slotSkills.indexOf(skills[i]!.def.id);
      const aura = this.auras[slot]!;
      const icon = this.icons[slot]!;
      const untilMs = this.activeUntilMs[slot]!;
      if (nowMs < untilMs) {
        const center = (this.player.body as Phaser.Physics.Arcade.Body).center;
        const sinceStartMs = nowMs - this.activeSinceMs[slot]!;
        aura
          .setPosition(center.x, center.y)
          .setScale(
            pulseScale(sinceStartMs, BUFF_AURA.pulseMs, BUFF_AURA.minScale, BUFF_AURA.maxScale),
          )
          .setVisible(true);
        // From the body, like the aura: the sprite's x / y lag a frame (written back on POST_UPDATE).
        const spriteTop = center.y - this.player.displayHeight / 2;
        icon.setPosition(center.x, spriteTop - BUFF_AURA.iconGapPx).setVisible(true);
      } else {
        aura.setVisible(false);
        icon.setVisible(false);
      }
    }
    this.pulses.animate(nowMs);
  }

  /**
   * A contact hit is about to land at `nowMs`: starts every enabled contact-hit buff skill that is
   * ready, then returns the product of the buffs' contact multipliers (1 when none is active). The
   * caller has already checked that the hit can land, so a blocked hit never starts a buff. Timer
   * buffs never start here but cut the hit while active. No allocation.
   */
  onContactHit(skills: readonly OwnedSkill[], nowMs: number): number {
    let multiplier = 1;
    for (let i = 0; i < skills.length; i++) {
      const skill = skills[i]!;
      const buff = skill.def.selfBuff;
      if (skill.def.kind !== 'buff' || buff === null) continue;
      const slot = this.slotSkills.indexOf(skill.def.id);
      // The enabled flag only stops new activations: an active buff keeps cutting until it ends.
      if (
        buff.trigger === 'contactHit' &&
        isSkillEnabled(skill.def.id) &&
        skill.cooldown.tryFire(nowMs)
      ) {
        this.start(slot, skill, nowMs);
      }
      multiplier *= contactMultiplier(this.activeUntilMs[slot]!, nowMs, skill.effect.strength);
    }
    return multiplier;
  }

  /** The skill takes the next free aura with its own texture, and its hit window bonus (level 1). */
  onSkillAdded(def: SkillDef): void {
    const slot = this.slotSkills.length;
    this.slotSkills.push(def.id);
    this.auras[slot]!.setTexture(BUFF_AURA_TEXTURE_KEYS[def.id]);
    this.icons[slot]!.setTexture(BUFF_ICON_TEXTURE_KEYS[def.id]);
    this.activeUntilMs[slot] = 0;
    this.activeSinceMs[slot] = 0;
    this.invulnerabilityAddMs[slot] = windowBonusAt(def, 1);
    this.pulses.resetSlot(slot, def.color);
    this.applyInvulnerability();
  }

  /**
   * Frees the skill's slot (the later slots move down one). Its hit window bonus is kept for the
   * rest of the run: Endure L5's +200 ms survives the union into Frenzy.
   */
  onSkillRemoved(def: SkillDef): void {
    const slot = this.slotSkills.indexOf(def.id);
    if (slot < 0) return;
    this.keptWindowBonusMs += this.invulnerabilityAddMs[slot]!;
    const usedCount = this.slotSkills.length;
    this.slotSkills.splice(slot, 1);
    removeSlot(this.activeUntilMs, slot, usedCount, 0);
    removeSlot(this.activeSinceMs, slot, usedCount, 0);
    removeSlot(this.invulnerabilityAddMs, slot, usedCount, 0);
    this.pulses.removeSlot(slot, usedCount);
    for (let index = slot; index < this.slotSkills.length; index++) {
      const movedDef = SKILLS[this.slotSkills[index]!];
      this.auras[index]!.setTexture(BUFF_AURA_TEXTURE_KEYS[movedDef.id]);
      this.icons[index]!.setTexture(BUFF_ICON_TEXTURE_KEYS[movedDef.id]);
      this.pulses.tintSlot(index, movedDef.color);
    }
    this.applyInvulnerability();
  }

  onSkillLevelChanged(skill: OwnedSkill): void {
    const slot = this.slotSkills.indexOf(skill.def.id);
    this.invulnerabilityAddMs[slot] = windowBonusAt(skill.def, skill.level);
    this.applyInvulnerability();
  }

  /**
   * Hides every aura, icon and pulse ring (the run ended, or an evolution moved the slots). Does
   * not touch the loadout's active bonus: `SkillSystem` ends it with the run.
   */
  hideEffects(): void {
    for (let slot = 0; slot < MAX_BUFF_SKILLS; slot++) {
      this.auras[slot]!.setVisible(false);
      this.icons[slot]!.setVisible(false);
    }
    this.pulses.hideRings();
  }

  /** Called from the scene's SHUTDOWN (plain images do not destroy themselves). */
  destroy(): void {
    for (let slot = 0; slot < MAX_BUFF_SKILLS; slot++) {
      this.auras[slot]!.destroy();
      this.icons[slot]!.destroy();
    }
    this.pulses.destroy();
  }

  /** Number of buff skills taken. */
  slotCount(): number {
    return this.slotSkills.length;
  }

  /** Slot of buff skill `id`; -1 if it is not owned. */
  slotOf(id: SkillId): number {
    return this.slotSkills.indexOf(id);
  }

  /** The skill of slot `slot`. */
  skillAt(slot: number): SkillId {
    return this.slotSkills[slot]!;
  }

  /** Run-clock time the buff of slot `slot` ends (its last end once over; 0 if never started). */
  activeUntilMsAt(slot: number): number {
    return this.activeUntilMs[slot]!;
  }

  /** Pulses the buff of slot `slot` has fired this run. */
  pulseCountAt(slot: number): number {
    return this.pulses.countAt(slot);
  }

  /** True while the aura of slot `slot` shows. */
  isAuraVisibleAt(slot: number): boolean {
    return this.auras[slot]!.visible;
  }

  /** Current scale of the aura in slot `slot` (its last scale once hidden). */
  auraScaleAt(slot: number): number {
    return this.auras[slot]!.scaleX;
  }

  /** True while the icon of slot `slot` shows. */
  isIconVisibleAt(slot: number): boolean {
    return this.icons[slot]!.visible;
  }

  /** Y in px of the bottom edge of the icon of slot `slot`. */
  iconBottomYAt(slot: number): number {
    return this.icons[slot]!.y;
  }

  /** Y in px of the top edge of the highest icon showing, or NaN if none shows. No allocation. */
  visibleIconTopY(): number {
    let topY = Number.NaN;
    for (let slot = 0; slot < MAX_BUFF_SKILLS; slot++) {
      const icon = this.icons[slot]!;
      if (!icon.visible) continue;
      const iconTopY = icon.y - icon.displayHeight;
      if (Number.isNaN(topY) || iconTopY < topY) topY = iconTopY;
    }
    return topY;
  }

  /** Starts the buff of `slot` at `nowMs`: it lasts the skill's effect duration; its pulses restart. */
  private start(slot: number, skill: OwnedSkill, nowMs: number): void {
    this.activeSinceMs[slot] = nowMs;
    // INT lengthens the active time; the pulses restart with the scaled end time.
    this.activeUntilMs[slot] = nowMs + skill.effect.durationMs * this.hooks.buffDurationScale();
    this.pulses.restart(slot, nowMs, this.activeUntilMs[slot]);
    this.callbacks.onCast(skill.def, nowMs);
  }

  /**
   * Base hit window of the character plus the bonus of every buff skill at its level, plus the
   * bonus kept from buff skills that left the loadout.
   */
  private applyInvulnerability(): void {
    let windowMs = this.player.character.stats.invulnerabilityMs + this.keptWindowBonusMs;
    for (let slot = 0; slot < this.slotSkills.length; slot++) {
      windowMs += this.invulnerabilityAddMs[slot]!;
    }
    this.player.setInvulnerabilityMs(windowMs);
  }
}

/** Hit window bonus of buff skill `def` at `level`: its `invulnerabilityAddMs` once the level is reached. */
function windowBonusAt(def: SkillDef, level: number): number {
  const buff = def.selfBuff;
  if (buff === null || level < buff.invulnerabilityFromLevel) return 0;
  return buff.invulnerabilityAddMs;
}
