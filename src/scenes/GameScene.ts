import Phaser from 'phaser';
import type { Enemy } from '../entities/Enemy';
import { Player } from '../entities/Player';
import type { Projectile } from '../entities/Projectile';
import { createRunClock, type RunClock } from '../logic/runClock';
import type { RunSummary } from '../logic/runSummary';
import { EnemySystem } from '../systems/EnemySystem';
import { PlayerController } from '../systems/PlayerController';
import { getProjectilePoolSize, getRunOptions } from '../systems/runOptions';
import { Spawner } from '../systems/Spawner';
import { WeaponSystem } from '../systems/WeaponSystem';

export class GameScene extends Phaser.Scene {
  clock!: RunClock;
  player!: Player;
  enemies!: EnemySystem;
  weapons!: WeaponSystem;
  /** Enemies killed this run. */
  kills = 0;
  /** Player level (Phase 4 changes). */
  level = 1;
  /** Set when the run ends; null while it is running. */
  runSummary: RunSummary | null = null;
  private controller!: PlayerController;
  private spawner!: Spawner;
  private bg!: Phaser.GameObjects.TileSprite;
  private skipNextUpdate = true;
  private runEnded = false;

  constructor() {
    super('Game');
  }

  /**
   * Runs on every (re)start of the scene. Phaser reuses this instance on restart and does not rerun
   * field initializers, so every per-run field is reset here.
   */
  create(): void {
    this.clock = createRunClock();
    this.skipNextUpdate = true;
    this.kills = 0;
    this.level = 1;
    this.runSummary = null;
    this.runEnded = false;
    this.bg = this.add
      .tileSprite(0, 0, this.scale.width, this.scale.height, 'ground')
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(-10);
    this.player = new Player(this, 0, 0).setDepth(1);
    this.controller = new PlayerController(this, this.player);
    this.controller.update();
    const cam = this.cameras.main;
    cam.startFollow(this.player, false, 1, 1);
    cam.on(Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, this.syncBackground);

    // The Arcade World is rebuilt on restart, so colliders are created here and never cached.
    const options = getRunOptions();
    this.enemies = new EnemySystem(this, this.player, options.enemyPoolSize);
    this.spawner = new Spawner(this.enemies);
    this.weapons = new WeaponSystem(this, this.player, this.enemies, getProjectilePoolSize());
    // Creation order is fixed for determinism: player-enemy overlap, enemy self-collider, then
    // projectile-enemy overlap.
    this.physics.add.overlap(this.player, this.enemies.group, this.onEnemyContact);
    if (options.separation === 'arcade') {
      this.physics.add.collider(this.enemies.group, this.enemies.group);
    }
    this.physics.add.overlap(this.weapons.group, this.enemies.group, this.onProjectileHit);

    this.events.on(Phaser.Scenes.Events.PRE_UPDATE, this.onPreUpdate);
    // Phaser does not clear listeners on scene.events at shutdown, so remove ours.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      cam.off(Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, this.syncBackground);
      this.events.off(Phaser.Scenes.Events.PRE_UPDATE, this.onPreUpdate);
      this.enemies.destroy();
      this.weapons.destroy();
    });
  }

  private readonly syncBackground = (cam: Phaser.Cameras.Scene2D.Camera): void => {
    // Whole pixels: fractional offsets blur the 1px grid lines under Scale.FIT.
    this.bg.tilePositionX = Math.round(cam.scrollX);
    this.bg.tilePositionY = Math.round(cam.scrollY);
  };

  /** One PRE_UPDATE handler: velocities must be set before Arcade integrates in UPDATE. */
  private readonly onPreUpdate = (): void => {
    this.controller.update();
    this.enemies.update();
    this.weapons.update(this.clock.elapsedMs);
    this.player.setAlpha(this.player.isInvulnerable(this.clock.elapsedMs) ? 0.5 : 1);
  };

  /** Overlap callback (fires during UPDATE, after movement). */
  private readonly onEnemyContact: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback = (
    _playerObject,
    enemyObject,
  ): void => {
    if (this.runEnded) return;
    const enemy = enemyObject as unknown as Enemy;
    this.player.tryDamage(enemy.def.contactDamage, this.clock.elapsedMs);
    if (this.player.health.dead) this.endRun();
  };

  /**
   * Projectile-enemy overlap (fires during UPDATE). Phaser's collideGroupVsGroup passes the first
   * group's child, then the second group's (World.collideSpriteVsGroup: bodyA.gameObject,
   * bodyB.gameObject), so the arguments are (projectile, enemy). Releasing either body here is safe:
   * separate() skips pairs with a disabled body. Hits on the frame the player dies are dropped.
   */
  private readonly onProjectileHit: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback = (
    projectileObject,
    enemyObject,
  ): void => {
    if (this.runEnded) return;
    const projectile = projectileObject as unknown as Projectile;
    const enemy = enemyObject as unknown as Enemy;
    if (!projectile.active || !enemy.active) return;
    projectile.registerHit();
    if (enemy.takeDamage(projectile.damage)) {
      this.enemies.kill(enemy);
      this.kills++;
    }
  };

  /**
   * Freezes the run and opens the GameOver overlay. pause() and launch() are queued until the next
   * game step, so this frame's update() still runs: it checks `runEnded`.
   */
  private endRun(): void {
    this.runEnded = true;
    this.runSummary = { timeMs: this.clock.elapsedMs, kills: this.kills, level: this.level };
    this.player.setVelocity(0, 0);
    this.scene.launch('GameOver', this.runSummary);
    this.scene.pause();
  }

  override update(_t: number, delta: number): void {
    if (this.skipNextUpdate) {
      this.skipNextUpdate = false;
      return;
    }
    if (this.runEnded) return;
    const tickedFrames = this.clock.advance(delta);
    this.spawner.update(tickedFrames);
  }
}
