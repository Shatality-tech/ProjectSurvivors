import type Phaser from 'phaser';
import { COUNTER_LOOK } from '../../../data/skillLooks';
import { MAX_PROC_SKILLS, type SkillDef, type SkillId } from '../../../data/skills';
import type { Enemy } from '../../../enemies/Enemy';
import type { EnemySystem } from '../../../enemies/EnemySystem';
import type { Player } from '../../../player/Player';
import { isSkillEnabled } from '../../../run/runOverrides';
import { gameRng } from '../../../shared/rng';
import { registerPool } from '../../../shared/poolRegistry';
import { TEXTURE_KEYS } from '../../../shared/textureKeys';
import { isReflectWindowOpen, rollsBlock } from '../../rules/proc';
import { fadeAlpha } from '../../rules/skillLooks';
import type { OwnedSkill } from '../../SkillLoadout';
import type { SkillHooks, SkillKindBehaviour } from '../skillKind';
import { ReflectLooks } from './ReflectLooks';

/** How long one counter flash shows: the longer of its two parts. */
const FLASH_MS = Math.max(COUNTER_LOOK.ringMs, COUNTER_LOOK.burstMs);

/** What `CounterProcs` works with besides the scene and the player. */
export interface CounterProcOptions {
  readonly enemies: EnemySystem;
  readonly hooks: SkillHooks;
  /** The proc skill `def` just blocked a contact hit at `nowMs` (run-clock ms): Ignition Break fires on it and the block calls out the skill's name. */
  readonly onBlock: (def: SkillDef, nowMs: number) => void;
}

/**
 * The proc kind (Counter Attack, Death Bound): never acts on its own frame. When an enemy's contact
 * hit is about to land, `tryBlock` rolls once per owned proc skill from the `procs` stream; on a
 * success the hit is blocked, the touching enemy takes the skill's damage, and a white ring flashes
 * on the player with a yellow starburst on the enemy. A proc skill with a reflect window (Death
 * Bound) also keeps a timed window: while it is open contact damage is cut and every contact hit
 * that lands is dealt back to the enemies around the player (`reflect`). Looks are preallocated, per
 * proc slot (the n-th proc skill in the loadout).
 */
export class CounterProcs implements SkillKindBehaviour {
  /** Rolls drawn this run (one per contact hit that reached a proc skill). */
  rollCount = 0;
  /** Contact hits blocked this run. */
  blockCount = 0;
  /** Reflect bursts this run (one per landed contact hit inside an open window). */
  reflectCount = 0;
  /** Enemies hit by reflect bursts this run (one per enemy per burst). */
  reflectHitCount = 0;

  private readonly rings: Phaser.GameObjects.Image[] = [];
  private readonly bursts: Phaser.GameObjects.Image[] = [];
  private readonly reflectLooks: ReflectLooks;
  private readonly startMs = new Float64Array(MAX_PROC_SKILLS);
  /** Run-clock time until which each slot's flash shows; 0 = hidden. */
  private readonly untilMs = new Float64Array(MAX_PROC_SKILLS);
  /**
   * Run-clock time each slot's reflect window first opened; NaN until the first ticked frame after
   * the skill was taken (so the window opens at once), and again after a proc skill is added or removed.
   */
  private readonly windowStartMs = new Float64Array(MAX_PROC_SKILLS).fill(Number.NaN);
  private visibleCount = 0;
  private visibleReflectLooks = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    private readonly options: CounterProcOptions,
  ) {
    for (let slot = 0; slot < MAX_PROC_SKILLS; slot++) {
      this.rings.push(
        scene.add
          .image(0, 0, TEXTURE_KEYS.counterRing)
          .setTint(COUNTER_LOOK.ringColor)
          .setDepth(COUNTER_LOOK.ringDepth)
          .setVisible(false),
      );
      this.bursts.push(
        scene.add
          .image(0, 0, TEXTURE_KEYS.strikeFlash)
          .setTint(COUNTER_LOOK.burstTint)
          .setScale(COUNTER_LOOK.burstScale)
          .setDepth(1.5)
          .setVisible(false),
      );
    }
    this.reflectLooks = new ReflectLooks(scene, player);
  }

  /** Adds the look pools to the registry; called by the scene after every other pool exists. */
  registerPools(): void {
    registerPool({
      name: 'counterFlashes',
      active: () => this.visibleCount,
      total: () => MAX_PROC_SKILLS,
    });
  }

  /** Adds the reflect look pool (window rings and bursts); called after the evolution pools. */
  registerReflectPools(): void {
    this.reflectLooks.registerPools(() => this.visibleReflectLooks);
  }

  updateBeforePhysics(): void {
    // A proc skill reacts to hits (see tryBlock); it has nothing to do before physics.
  }

  /**
   * Opens a new reflect window on its first ticked frame, then animates and hides the flashes and
   * the reflect looks on the run clock. No allocation.
   */
  updateAfterPhysics(skills: readonly OwnedSkill[], tickedFrames: number, nowMs: number): void {
    // A boss kill earlier in this frame ended the run and hid the looks: do not show them again.
    if (this.options.hooks.isRunEnded()) return;
    this.startWindows(skills, tickedFrames, nowMs);
    let visible = 0;
    for (let slot = 0; slot < MAX_PROC_SKILLS; slot++) {
      if (nowMs >= this.untilMs[slot]!) {
        this.rings[slot]!.setVisible(false);
        this.bursts[slot]!.setVisible(false);
        continue;
      }
      visible++;
      this.animate(slot, nowMs - this.startMs[slot]!);
    }
    this.visibleCount = visible;
    this.animateReflectLooks(skills, nowMs);
  }

  onSkillAdded(): void {
    // A new proc skill starts with its flash hidden and its window closed until the next ticked frame.
    this.resetWindows();
  }

  onSkillRemoved(): void {
    // Proc slots follow the loadout order; the evolved skill's window starts afresh.
    this.resetWindows();
  }

  onSkillLevelChanged(): void {
    // The chance and damage are read from the skill on every roll.
  }

  /** Hides every flash and reflect look of every slot (the run ended, or an evolution moved the slots). */
  hideEffects(): void {
    for (let slot = 0; slot < MAX_PROC_SKILLS; slot++) {
      this.untilMs[slot] = 0;
      this.rings[slot]!.setVisible(false);
      this.bursts[slot]!.setVisible(false);
    }
    this.reflectLooks.hide();
    this.visibleCount = 0;
    this.visibleReflectLooks = 0;
  }

  /** Called from the scene's SHUTDOWN (plain images do not destroy themselves). */
  destroy(): void {
    for (let slot = 0; slot < MAX_PROC_SKILLS; slot++) {
      this.rings[slot]!.destroy();
      this.bursts[slot]!.destroy();
    }
    this.reflectLooks.destroy();
  }

  /**
   * An enemy's contact hit is about to land at `nowMs` (run-clock ms). Rolls once for each owned
   * proc skill that triggers on contact hits, until one blocks: the touching `enemy` then takes
   * the skill's damage, the flash starts and `onBlock` fires (Ignition Break). Returns true if the
   * hit was blocked.
   */
  tryBlock(skills: readonly OwnedSkill[], enemy: Enemy, nowMs: number): boolean {
    let slot = 0;
    for (let i = 0; i < skills.length; i++) {
      const skill = skills[i]!;
      if (skill.def.kind !== 'proc') continue;
      const thisSlot = slot;
      slot++;
      if (!isSkillEnabled(skill.def.id) || skill.def.proc?.trigger !== 'contactHit') continue;
      this.rollCount++;
      if (!rollsBlock(skill.effect.strength, gameRng('procs').next())) continue;
      this.blockCount++;
      // The flash is placed before the hit: a kill releases the enemy sprite.
      this.startFlash(thisSlot, enemy, nowMs);
      // Counter Attack's answer is a sure crit (RO); other procs roll like any hit.
      const critMode = skill.def.proc.sureCrit ? 'sure' : 'roll';
      this.options.hooks.hitEnemy(enemy, skill.stats.damage, skill.def.id, critMode);
      this.options.onBlock(skill.def, nowMs);
      return true;
    }
    return false;
  }

  /**
   * The factor open reflect windows put on a contact hit at `nowMs`: the product of `1 - cut` over
   * every open window, 1 when none is open. No allocation.
   */
  contactMultiplier(skills: readonly OwnedSkill[], nowMs: number): number {
    let multiplier = 1;
    let slot = 0;
    for (let i = 0; i < skills.length; i++) {
      const skill = skills[i]!;
      if (skill.def.kind !== 'proc') continue;
      if (this.isWindowOpenAt(slot, skill, nowMs)) {
        multiplier *= 1 - skill.def.reflectWindow!.contactDamageCut;
      }
      slot++;
    }
    return multiplier;
  }

  /**
   * A contact hit of `rawDamage` (before the player's cuts) just landed at `nowMs`: for each open
   * reflect window, every active enemy whose centre is within its radius takes `rawDamage` times
   * its multiplier, and the reflect burst shows. Stops once the run has ended. No allocation.
   */
  reflect(skills: readonly OwnedSkill[], rawDamage: number, nowMs: number): void {
    let slot = 0;
    for (let i = 0; i < skills.length; i++) {
      const skill = skills[i]!;
      if (skill.def.kind !== 'proc') continue;
      const thisSlot = slot;
      slot++;
      if (!this.isWindowOpenAt(thisSlot, skill, nowMs)) continue;
      if (this.options.hooks.isRunEnded()) return;
      const reflect = skill.def.reflectWindow!;
      this.reflectCount++;
      this.reflectLooks.startBurst(thisSlot, nowMs);
      this.hitAround(rawDamage * reflect.reflectMultiplier, reflect.radiusPx, skill.def.id);
    }
  }

  /** True while any enabled proc skill's reflect window is open at `nowMs`. */
  isAnyWindowOpen(skills: readonly OwnedSkill[], nowMs: number): boolean {
    if (this.options.hooks.isRunEnded()) return false;
    let slot = 0;
    for (let i = 0; i < skills.length; i++) {
      const skill = skills[i]!;
      if (skill.def.kind !== 'proc') continue;
      if (this.isWindowOpenAt(slot, skill, nowMs)) return true;
      slot++;
    }
    return false;
  }

  /** Number of counter flashes currently showing. */
  visibleFlashCount(): number {
    return this.visibleCount;
  }

  /** True if proc slot `slot` (owned skill `skill`) has a reflect window and it is open at `nowMs`. */
  private isWindowOpenAt(slot: number, skill: OwnedSkill, nowMs: number): boolean {
    const reflect = skill.def.reflectWindow;
    if (reflect === null || !isSkillEnabled(skill.def.id)) return false;
    const windowStartMs = this.windowStartMs[slot]!;
    if (Number.isNaN(windowStartMs)) return false;
    return isReflectWindowOpen(windowStartMs, nowMs, reflect.periodMs, reflect.openMs);
  }

  /** Sets the first opening of every reflect window that has none yet, on a ticked frame. */
  private startWindows(skills: readonly OwnedSkill[], tickedFrames: number, nowMs: number): void {
    if (tickedFrames <= 0) return;
    let slot = 0;
    for (let i = 0; i < skills.length; i++) {
      const skill = skills[i]!;
      if (skill.def.kind !== 'proc') continue;
      if (skill.def.reflectWindow !== null && Number.isNaN(this.windowStartMs[slot]!)) {
        this.windowStartMs[slot] = nowMs;
      }
      slot++;
    }
  }

  private resetWindows(): void {
    this.windowStartMs.fill(Number.NaN);
    this.hideEffects();
  }

  /** Damages every active enemy whose centre is within `radiusPx` of the player; `sourceId` is the skill credited in the tally. */
  private hitAround(damage: number, radiusPx: number, sourceId: SkillId): void {
    const radiusSquared = radiusPx * radiusPx;
    const targets = this.options.enemies.members();
    for (let i = 0; i < targets.length; i++) {
      if (this.options.hooks.isRunEnded()) return;
      const enemy = targets[i]!;
      if (!enemy.active) continue;
      const dx = enemy.x - this.player.x;
      const dy = enemy.y - this.player.y;
      if (dx * dx + dy * dy > radiusSquared) continue;
      this.reflectHitCount++;
      // A reflect is damage taken sent back, not an attack: it never crits.
      this.options.hooks.hitEnemy(enemy, damage, sourceId, 'never');
    }
  }

  private startFlash(slot: number, enemy: Enemy, nowMs: number): void {
    this.startMs[slot] = nowMs;
    this.untilMs[slot] = nowMs + FLASH_MS;
    this.bursts[slot]!.setPosition(enemy.x, enemy.y);
    this.animate(slot, 0);
  }

  /** Grows the ring around the player and fades both parts, `elapsedMs` after the block. */
  private animate(slot: number, elapsedMs: number): void {
    const ringProgress = Math.min(elapsedMs / COUNTER_LOOK.ringMs, 1);
    const ringScale =
      COUNTER_LOOK.ringStartScale +
      (COUNTER_LOOK.ringEndScale - COUNTER_LOOK.ringStartScale) * ringProgress;
    this.rings[slot]!.setPosition(this.player.x, this.player.y)
      .setScale(ringScale)
      .setAlpha(fadeAlpha(elapsedMs, COUNTER_LOOK.ringMs))
      .setVisible(true);
    this.bursts[slot]!.setAlpha(fadeAlpha(elapsedMs, COUNTER_LOOK.burstMs)).setVisible(true);
  }

  /** Shows each open window's ring and each running reflect burst; hides the rest. */
  private animateReflectLooks(skills: readonly OwnedSkill[], nowMs: number): void {
    let visible = 0;
    let slot = 0;
    for (let i = 0; i < skills.length; i++) {
      const skill = skills[i]!;
      if (skill.def.kind !== 'proc') continue;
      const thisSlot = slot;
      slot++;
      const reflect = skill.def.reflectWindow;
      if (reflect === null) continue;
      const isOpen = this.isWindowOpenAt(thisSlot, skill, nowMs);
      visible += this.reflectLooks.update(thisSlot, reflect, isOpen, nowMs);
    }
    this.visibleReflectLooks = visible;
  }
}
