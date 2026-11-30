import Phaser from 'phaser';
import { MAX_ORBIT_BLADES, SKILLS } from '../../../data/skills';
import { registerPool } from '../../../shared/poolRegistry';
import type { Enemy } from '../../../enemies/Enemy';
import type { Player } from '../../../player/Player';
import type { Vec2 } from '../../../shared/vec2';
import {
  advancePhase,
  bladeAngle,
  bladeOffset,
  createRehitGate,
  type RehitGate,
} from '../../rules/orbitMath';
import type { SkillStats } from '../../rules/skillStats';
import type { EnemySystem } from '../../../enemies/EnemySystem';
import { TEXTURE_KEYS } from '../../../shared/textureKeys';

/**
 * The orbit kind's blades: a pool of body-less Images circling the player. Hits are distance
 * checks (blade circle touches enemy circle), gated per blade and enemy life by a RehitGate.
 */
export class OrbitBlades {
  private readonly group: Phaser.GameObjects.Group;
  private readonly gates: RehitGate[] = [];
  private readonly scratch: Vec2 = { x: 0, y: 0 };
  /** Blade positions used for hit checks (sprite-based, see update). */
  private readonly bladeX = new Float64Array(MAX_ORBIT_BLADES);
  private readonly bladeY = new Float64Array(MAX_ORBIT_BLADES);
  private phase = 0;
  private visibleCount = 0;
  /** Blade hits that dealt damage this run (the pool is rebuilt per run). */
  hitCount = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    private readonly enemies: EnemySystem,
    private readonly hitEnemy: (enemy: Enemy, damage: number) => void,
    private readonly isRunEnded: () => boolean,
  ) {
    this.group = scene.add.group({ maxSize: MAX_ORBIT_BLADES });
    // Two loops on purpose: a get-then-release loop would hand back the same member every time.
    for (let i = 0; i < MAX_ORBIT_BLADES; i++) {
      this.group.create(0, 0, TEXTURE_KEYS.orbitBlade, undefined, false, false);
    }
    const blades = this.blades();
    for (let i = 0; i < blades.length; i++) {
      blades[i]!.setActive(false).setVisible(false).setDepth(2);
    }
    // One gate per blade, sized to every enemy slot (regular + boss, and the bench's larger pool).
    const slotCount = this.enemies.members().length;
    for (let i = 0; i < MAX_ORBIT_BLADES; i++) this.gates.push(createRehitGate(slotCount));
    registerPool({
      name: 'orbitBlades',
      active: () => this.visibleCount,
      total: () => MAX_ORBIT_BLADES,
    });
  }

  /** Called when the orbit skill is taken: phase back to 0 degrees (+x) and no remembered hits. */
  activate(): void {
    this.phase = 0;
    for (let i = 0; i < this.gates.length; i++) this.gates[i]!.reset();
  }

  /**
   * Runs from GameScene.update() after physics. Turns by the frames the run clock ticked, places
   * `stats.count` blades and, on a ticked frame, hits touched enemies. Disabled: hides everything.
   * Blades are drawn from the player's body centre (the sprite is only written back on POST_UPDATE);
   * hit checks use sprite positions of both sides, which are consistently one frame old. No allocation.
   */
  update(stats: SkillStats, tickedFrames: number, nowMs: number, enabled: boolean): void {
    if (!enabled) {
      this.hideAll();
      return;
    }
    this.phase = advancePhase(this.phase, stats.speed, tickedFrames);
    const center = (this.player.body as Phaser.Physics.Arcade.Body).center;
    const blades = this.blades();
    this.visibleCount = stats.count;
    for (let k = 0; k < blades.length; k++) {
      const blade = blades[k]!;
      if (k >= stats.count) {
        blade.setActive(false).setVisible(false);
        continue;
      }
      const angle = bladeAngle(this.phase, k, stats.count);
      const offset = bladeOffset(angle, stats.range, this.scratch);
      blade.setPosition(center.x + offset.x, center.y + offset.y);
      // `angle` is in degrees. The sword tile points up (-y), so a quarter turn past the outward angle points it away from the player.
      blade.setRotation((angle * Math.PI) / 180 + Math.PI / 2);
      blade.setActive(true).setVisible(true);
      this.bladeX[k] = this.player.x + offset.x;
      this.bladeY[k] = this.player.y + offset.y;
    }
    if (tickedFrames <= 0) return;

    const bladeRadius = SKILLS.sight.radius;
    const targets = this.enemies.members();
    for (let k = 0; k < stats.count; k++) {
      for (let slot = 0; slot < targets.length; slot++) {
        if (this.isRunEnded()) return;
        const enemy = targets[slot]!;
        if (!enemy.active) continue;
        const reach = bladeRadius + enemy.def.radius;
        const dx = enemy.x - this.bladeX[k]!;
        const dy = enemy.y - this.bladeY[k]!;
        if (dx * dx + dy * dy > reach * reach) continue;
        if (this.gates[k]!.tryHit(slot, enemy.lifeId, nowMs, stats.cooldownMs)) {
          this.hitCount++;
          this.hitEnemy(enemy, stats.damage);
        }
      }
    }
  }

  /** Blades currently shown (0 when the orbit skill is off or not owned). */
  get shownCount(): number {
    return this.visibleCount;
  }

  /** Hides every blade (orbit skill disabled or not owned). */
  hideAll(): void {
    const blades = this.blades();
    for (let i = 0; i < blades.length; i++) blades[i]!.setActive(false).setVisible(false);
    this.visibleCount = 0;
  }

  /** Positions of the visible blades in blade order. Allocates: `state()` only. */
  positions(): { x: number; y: number }[] {
    const result: { x: number; y: number }[] = [];
    const blades = this.blades();
    for (let i = 0; i < blades.length; i++) {
      if (blades[i]!.visible) result.push({ x: blades[i]!.x, y: blades[i]!.y });
    }
    return result;
  }

  /** Art data of the visible blades for `state().art`. Allocates: `state()` only. */
  artList(): { x: number; y: number; texture: string; displayWidth: number; rotation: number }[] {
    const list = [];
    const blades = this.blades();
    for (let i = 0; i < blades.length; i++) {
      const blade = blades[i]!;
      if (!blade.visible) continue;
      list.push({
        x: blade.x,
        y: blade.y,
        texture: blade.texture.key,
        displayWidth: blade.displayWidth,
        rotation: blade.rotation,
      });
    }
    return list;
  }

  /** Called from the scene's SHUTDOWN (a plain group does not destroy its children on its own). */
  destroy(): void {
    this.group.destroy(true);
  }

  private blades(): Phaser.GameObjects.Image[] {
    return this.group.getChildren() as Phaser.GameObjects.Image[];
  }
}
