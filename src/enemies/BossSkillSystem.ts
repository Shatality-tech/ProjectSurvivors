import type Phaser from 'phaser';
import { BOSS_VIEW } from '../data/bosses';
import { isEnemyId } from '../data/enemies';
import type { Player } from '../player/Player';
import { getBossSkillIds } from '../run/runOverrides';
import type { TelegraphSystem } from '../feel/TelegraphSystem';
import type { Enemy } from './Enemy';
import type { EnemySystem } from './EnemySystem';
import { isFullyOnScreen, summonPoint } from './rules/bossGeometry';
import { isArmoured, runningSkill, stepBoss, type BossBrain } from './rules/bossMachine';
import type { BossDef, BossInput, SummonSkill, WallSkill } from './rules/bossTypes';
import type { FireWallSystem } from './FireWallSystem';
import type { WallPlacement } from './rules/fireWall';
import type { Vec2 } from '../shared/vec2';

/** What the boss skills need of the run. */
export interface BossSkillParts {
  readonly enemies: EnemySystem;
  readonly player: Player;
  readonly telegraphs: TelegraphSystem;
  /** Places the walls of the boss's Fire Wall skill. */
  readonly fireWalls: FireWallSystem;
  /** Max alive of the wave row the spawner uses for the frames just ticked (`StageSystem.currentMaxAlive`). */
  readonly currentMaxAlive: (tickedFrames: number) => number;
  /** Lands a skill hit of this damage (before the player's cuts) on the player (`CombatSystem.bossSkillHit`). */
  readonly hitPlayer: (boss: Enemy, damage: number) => void;
  /** True once the run has ended. */
  readonly isRunEnded: () => boolean;
}

/**
 * Runs the boss's skill machine each frame: fills its input from the bodies, steps it, and turns
 * the transitions into effects (the ground telegraph, the rush hit, the brood spawn). The decisions
 * are in `rules/bossMachine.ts`; this class only applies them.
 */
export class BossSkillSystem {
  /** Thief Bugs summoned this run, and how many a skill wanted but found no room for. */
  summonsSpawned = 0;
  summonsSkipped = 0;
  /** Rushes started this run, and skills cancelled (by a hold or a boss recycle) this run. */
  rushes = 0;
  cancels = 0;
  /** Slot of the telegraph on the ground, or -1. */
  private telegraphSlot = -1;
  private readonly input: BossInput = {
    dx: 0,
    dy: 0,
    onScreen: false,
    hpFraction: 1,
    bossX: 0,
    bossY: 0,
    bossRadius: 0,
    pushed: false,
    held: false,
    aimX: 0,
    aimY: 0,
  };
  private readonly point: Vec2 = { x: 0, y: 0 };
  /** The skill id list and boss def the brain's skill mask was last built from. */
  private maskIds: readonly string[] | null | undefined = undefined;
  private maskDef: BossDef | null = null;

  constructor(private readonly parts: BossSkillParts) {}

  /**
   * Once per run frame, after the status ticks. `nowMs` is the run clock after this frame's
   * advance, `tickedFrames` the frames that advance ran. Steps the machine before anything reads
   * its result, so a stun applied this frame cancels the skill before it can hit. No allocation.
   */
  update(nowMs: number, tickedFrames: number): void {
    const boss = this.parts.enemies.boss;
    const brain = boss.brain;
    if (!boss.active || brain === null || brain.def === null) {
      this.hideTelegraph();
      return;
    }
    this.syncSkillMask(brain, brain.def);
    this.fillInput(boss, nowMs);
    const skillBefore = runningSkill(brain);
    const event = stepBoss(brain, this.input, nowMs);
    if (brain.rushHitThisStep && skillBefore?.kind === 'charge') {
      this.parts.hitPlayer(boss, skillBefore.damage * boss.enrageFactor);
      // The hit can end the run, or the boss (a reflect or Counter Attack can kill it).
      if (this.parts.isRunEnded() || !boss.active) return;
    }
    const skill = runningSkill(brain);
    switch (event) {
      case 'telegraph':
        if (skill?.kind === 'charge') this.showRushLine(brain, skill.dashPx, skill.widthPx);
        if (skill?.kind === 'wall') this.showWallLine(brain.wall, skill);
        break;
      case 'act':
        this.hideTelegraph();
        if (skill?.kind === 'charge') this.rushes++;
        if (skill?.kind === 'summon') this.summon(boss, skill, tickedFrames);
        if (skill?.kind === 'wall') this.parts.fireWalls.place(brain.wall, skill, nowMs);
        break;
      case 'cancel':
        this.hideTelegraph();
        this.cancels++;
        break;
      default:
        if (!isArmoured(brain)) this.hideTelegraph();
    }
  }

  /** Hides the telegraph (a stage jump: the loop may be asleep, so nothing else would). */
  reset(): void {
    this.hideTelegraph();
  }

  /** Summoned enemies alive. Scans the pool: tests and the summon act only. */
  summonedAlive(): number {
    const members = this.parts.enemies.members();
    let count = 0;
    for (let i = 0; i < members.length; i++) {
      const enemy = members[i]!;
      if (enemy.active && enemy.summoned) count++;
    }
    return count;
  }

  /** Gives the brain the skills the test switch allows; rebuilt only when the list or the boss changes. */
  private syncSkillMask(brain: BossBrain, def: BossDef): void {
    const ids = getBossSkillIds();
    if (ids === this.maskIds && def === this.maskDef) return;
    this.maskIds = ids;
    this.maskDef = def;
    let mask = 0;
    for (let index = 0; index < def.skills.length; index++) {
      if (ids === null || ids.includes(def.skills[index]!.id)) mask |= 1 << index;
    }
    brain.skillMask = mask;
  }

  /** Fills the machine's input from the bodies' centres (sprites lag the bodies by a frame here). */
  private fillInput(boss: Enemy, nowMs: number): void {
    const { player } = this.parts;
    const bossCenter = (boss.body as Phaser.Physics.Arcade.Body).center;
    const playerCenter = (player.body as Phaser.Physics.Arcade.Body).center;
    const input = this.input;
    const radius = boss.def.radius;
    input.bossX = bossCenter.x;
    input.bossY = bossCenter.y;
    input.bossRadius = radius;
    input.dx = playerCenter.x - bossCenter.x;
    input.dy = playerCenter.y - bossCenter.y;
    input.onScreen = isFullyOnScreen(
      bossCenter.x,
      bossCenter.y,
      radius,
      playerCenter.x,
      playerCenter.y,
      BOSS_VIEW,
    );
    input.hpFraction = boss.hp / boss.def.hp;
    input.pushed = boss.statuses.isPushed(nowMs);
    input.held = boss.statuses.holdsPlace(nowMs);
    const aimed = player.movedOnce;
    input.aimX = aimed ? player.aimX : 0;
    input.aimY = aimed ? player.aimY : 0;
  }

  /** The red rectangle of the wall to come: x, y is its start end, so its centre is half a length along the angle. */
  private showWallLine(wall: WallPlacement, skill: WallSkill): void {
    const halfLength = skill.lengthPx / 2;
    this.telegraphSlot = this.parts.telegraphs.showLine(
      wall.centerX - wall.axisX * halfLength,
      wall.centerY - wall.axisY * halfLength,
      Math.atan2(wall.axisY, wall.axisX),
      skill.lengthPx,
      skill.thicknessPx,
    );
  }

  /** The red band: from one radius behind the locked origin to one radius past the dash end. */
  private showRushLine(brain: BossBrain, dashPx: number, widthPx: number): void {
    const radius = this.input.bossRadius;
    this.telegraphSlot = this.parts.telegraphs.showLine(
      brain.originX - brain.dirX * radius,
      brain.originY - brain.dirY * radius,
      Math.atan2(brain.dirY, brain.dirX),
      dashPx + 2 * radius,
      widthPx,
    );
  }

  private hideTelegraph(): void {
    if (this.telegraphSlot < 0) return;
    this.parts.telegraphs.hide(this.telegraphSlot);
    this.telegraphSlot = -1;
  }

  /**
   * Spawns the brood: evenly on a circle round the boss, as many as fit under the stage row's max
   * alive, the skill's own cap and the free slots; the rest is skipped. Ignores the spawning switch
   * (it is a boss skill, not the stream).
   */
  private summon(boss: Enemy, skill: SummonSkill, tickedFrames: number): void {
    if (!isEnemyId(skill.enemyId)) throw new Error(`Unknown summon enemy: ${skill.enemyId}`);
    const { enemies } = this.parts;
    const bossCenter = (boss.body as Phaser.Physics.Arcade.Body).center;
    const roomUnderStage = this.parts.currentMaxAlive(tickedFrames) - enemies.streamAliveCount();
    const roomUnderSkillCap = skill.maxSummonedAlive - this.summonedAlive();
    const room = Math.max(0, Math.min(skill.count, roomUnderStage, roomUnderSkillCap));
    let spawned = 0;
    for (let index = 0; index < room; index++) {
      summonPoint(bossCenter.x, bossCenter.y, skill.count, skill.circleRadiusPx, index, this.point);
      const bug = enemies.spawnAt(skill.enemyId, this.point.x, this.point.y);
      if (bug === null) break;
      bug.summoned = true;
      spawned++;
    }
    this.summonsSpawned += spawned;
    this.summonsSkipped += skill.count - spawned;
  }
}
