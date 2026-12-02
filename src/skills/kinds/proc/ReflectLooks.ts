import type Phaser from 'phaser';
import { COUNTER_LOOK, REFLECT_LOOK } from '../../../data/skillLooks';
import { MAX_PROC_SKILLS } from '../../../data/skills';
import type { Player } from '../../../player/Player';
import { registerPool } from '../../../shared/poolRegistry';
import { TEXTURE_KEYS } from '../../../shared/textureKeys';
import { fadeAlpha } from '../../rules/skillLooks';
import type { SkillReflectWindow } from '../../rules/skillTypes';

/**
 * The looks of Death Bound's reflect window: a dark-violet ring around the player while the window
 * is open and a ring burst on each reflect. Both reuse Counter Attack's ring texture, sized to the
 * window's radius. Preallocated, one pair per proc slot. Times are run-clock ms.
 */
export class ReflectLooks {
  private readonly windowRings: Phaser.GameObjects.Image[] = [];
  private readonly bursts: Phaser.GameObjects.Image[] = [];
  private readonly burstStartMs = new Float64Array(MAX_PROC_SKILLS);
  /** Run-clock time until which each slot's burst shows; 0 = hidden. */
  private readonly burstUntilMs = new Float64Array(MAX_PROC_SKILLS);

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
  ) {
    for (let slot = 0; slot < MAX_PROC_SKILLS; slot++) {
      this.windowRings.push(
        scene.add
          .image(0, 0, TEXTURE_KEYS.counterRing)
          .setTint(REFLECT_LOOK.color)
          .setAlpha(REFLECT_LOOK.windowAlpha)
          .setDepth(REFLECT_LOOK.windowDepth)
          .setVisible(false),
      );
      this.bursts.push(
        scene.add
          .image(0, 0, TEXTURE_KEYS.counterRing)
          .setTint(REFLECT_LOOK.color)
          .setDepth(REFLECT_LOOK.burstDepth)
          .setVisible(false),
      );
    }
  }

  /** Adds the pool (window rings and bursts) to the registry; called after the evolution pools. */
  registerPools(visibleCount: () => number): void {
    registerPool({
      name: 'reflectLooks',
      active: visibleCount,
      total: () => 2 * MAX_PROC_SKILLS,
    });
  }

  /** A reflect happened in `slot` at `nowMs`: its burst starts. */
  startBurst(slot: number, nowMs: number): void {
    this.burstStartMs[slot] = nowMs;
    this.burstUntilMs[slot] = nowMs + REFLECT_LOOK.burstMs;
  }

  /**
   * Shows or hides the window ring of `slot` and animates its burst. Returns how many of the two
   * show (0 to 2). No allocation.
   */
  update(slot: number, reflect: SkillReflectWindow, isWindowOpen: boolean, nowMs: number): number {
    const fullScale = reflect.radiusPx / COUNTER_LOOK.ringRadiusPx;
    let visible = 0;
    const windowRing = this.windowRings[slot]!;
    if (isWindowOpen) {
      windowRing.setPosition(this.player.x, this.player.y).setScale(fullScale).setVisible(true);
      visible++;
    } else {
      windowRing.setVisible(false);
    }
    const burst = this.bursts[slot]!;
    if (nowMs >= this.burstUntilMs[slot]!) {
      burst.setVisible(false);
      return visible;
    }
    const elapsedMs = nowMs - this.burstStartMs[slot]!;
    const progress = Math.min(elapsedMs / REFLECT_LOOK.burstMs, 1);
    const growth = REFLECT_LOOK.burstStartScale + (1 - REFLECT_LOOK.burstStartScale) * progress;
    burst
      .setPosition(this.player.x, this.player.y)
      .setScale(fullScale * growth)
      .setAlpha(fadeAlpha(elapsedMs, REFLECT_LOOK.burstMs))
      .setVisible(true);
    return visible + 1;
  }

  /** Hides every ring and burst and cancels the bursts (the run ended, or the slots moved). */
  hide(): void {
    for (let slot = 0; slot < MAX_PROC_SKILLS; slot++) {
      this.burstUntilMs[slot] = 0;
      this.windowRings[slot]!.setVisible(false);
      this.bursts[slot]!.setVisible(false);
    }
  }

  /** Called from the scene's SHUTDOWN (plain images do not destroy themselves). */
  destroy(): void {
    for (let slot = 0; slot < MAX_PROC_SKILLS; slot++) {
      this.windowRings[slot]!.destroy();
      this.bursts[slot]!.destroy();
    }
  }
}
