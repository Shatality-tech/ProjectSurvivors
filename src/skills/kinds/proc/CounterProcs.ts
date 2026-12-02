import type Phaser from 'phaser';
import { COUNTER_LOOK } from '../../../data/skillLooks';
import { MAX_PROC_SKILLS } from '../../../data/skills';
import type { Enemy } from '../../../enemies/Enemy';
import type { Player } from '../../../player/Player';
import { isSkillEnabled } from '../../../run/runOverrides';
import { gameRng } from '../../../shared/rng';
import { registerPool } from '../../../shared/poolRegistry';
import { TEXTURE_KEYS } from '../../../shared/textureKeys';
import { rollsBlock } from '../../rules/proc';
import { fadeAlpha } from '../../rules/skillLooks';
import type { OwnedSkill } from '../../SkillLoadout';
import type { SkillHooks, SkillKindBehaviour } from '../skillKind';

/** How long one counter flash shows: the longer of its two parts. */
const FLASH_MS = Math.max(COUNTER_LOOK.ringMs, COUNTER_LOOK.burstMs);

/**
 * The proc kind (Counter Attack): never acts on its own frame. When an enemy's contact hit is
 * about to land, `tryBlock` rolls once per owned proc skill from the `procs` stream; on a success
 * the hit is blocked, the touching enemy takes the skill's damage, and a white ring flashes on the
 * player with a yellow starburst on the enemy. Flashes are preallocated, one pair per proc slot.
 */
export class CounterProcs implements SkillKindBehaviour {
  /** Rolls drawn this run (one per contact hit that reached a proc skill). */
  rollCount = 0;
  /** Contact hits blocked this run. */
  blockCount = 0;

  private readonly rings: Phaser.GameObjects.Image[] = [];
  private readonly bursts: Phaser.GameObjects.Image[] = [];
  private readonly startMs = new Float64Array(MAX_PROC_SKILLS);
  /** Run-clock time until which each slot's flash shows; 0 = hidden. */
  private readonly untilMs = new Float64Array(MAX_PROC_SKILLS);
  private visibleCount = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    private readonly hooks: SkillHooks,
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
  }

  /** Adds the flash pool to the registry; called by the scene after every other pool exists. */
  registerPools(): void {
    registerPool({
      name: 'counterFlashes',
      active: () => this.visibleCount,
      total: () => MAX_PROC_SKILLS,
    });
  }

  updateBeforePhysics(): void {
    // A proc skill reacts to hits (see tryBlock); it has nothing to do before physics.
  }

  /** Animates and hides the flashes on the run clock. No allocation. */
  updateAfterPhysics(_skills: readonly OwnedSkill[], _tickedFrames: number, nowMs: number): void {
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
  }

  onSkillAdded(): void {
    // A new proc skill starts with its flash hidden.
  }

  onSkillLevelChanged(): void {
    // The chance and damage are read from the skill on every roll.
  }

  /** Hides both flashes of every slot (the run ended, or an evolution moved the slots). */
  hideEffects(): void {
    for (let slot = 0; slot < MAX_PROC_SKILLS; slot++) {
      this.untilMs[slot] = 0;
      this.rings[slot]!.setVisible(false);
      this.bursts[slot]!.setVisible(false);
    }
    this.visibleCount = 0;
  }

  /** Called from the scene's SHUTDOWN (plain images do not destroy themselves). */
  destroy(): void {
    for (let slot = 0; slot < MAX_PROC_SKILLS; slot++) {
      this.rings[slot]!.destroy();
      this.bursts[slot]!.destroy();
    }
  }

  /**
   * An enemy's contact hit is about to land at `nowMs` (run-clock ms). Rolls once for each owned
   * proc skill that triggers on contact hits, until one blocks: the touching `enemy` then takes
   * the skill's damage and the flash starts. Returns true if the hit was blocked.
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
      this.hooks.hitEnemy(enemy, skill.stats.damage);
      return true;
    }
    return false;
  }

  /** Number of counter flashes currently showing. */
  visibleFlashCount(): number {
    return this.visibleCount;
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
}
