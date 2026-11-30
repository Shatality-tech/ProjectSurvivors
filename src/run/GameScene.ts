import Phaser from 'phaser';
import type { Enemy } from '../enemies/Enemy';
import { Player } from '../player/Player';
import type { Projectile } from '../weapons/Projectile';
import { projectileMayHit } from '../weapons/rules/targeting';
import { createPauseState, type PauseReason, type PauseState } from './rules/pauseState';
import { RUN_LENGTH_MS } from '../data/waves';
import { decideOutcome, type RunOutcome } from './rules/runOutcome';
import { createRunClock, type RunClock } from './rules/runClock';
import type { RunSummary } from './rules/runSummary';
import { DamageNumberSystem } from '../feel/DamageNumberSystem';
import { EnemySystem } from '../enemies/EnemySystem';
import { FeelSystem } from '../feel/FeelSystem';
import { GemSystem } from '../progression/GemSystem';
import { PassiveSystem } from '../progression/PassiveSystem';
import { ProgressionSystem } from '../progression/ProgressionSystem';
import { WORLD } from '../data/world';
import { PlayerController } from '../player/PlayerController';
import { getProjectilePoolSize, getRunOptions } from '../app/runOptions';
import { getAudio } from '../audio/AudioDirector';
import { Spawner } from '../enemies/Spawner';
import { WeaponSystem } from '../weapons/WeaponSystem';
import { UPGRADES } from '../data/upgrades';
import { formatLoadout, type LoadoutEntry } from '../ui/rules/hudText';
import { Hud, type HudValues } from '../ui/Hud';
import { SCENE_KEYS } from '../shared/sceneKeys';
import { TEXTURE_KEYS } from '../shared/textureKeys';

export class GameScene extends Phaser.Scene {
  clock!: RunClock;
  player!: Player;
  enemies!: EnemySystem;
  weapons!: WeaponSystem;
  /** Enemies killed this run. */
  kills = 0;
  gems!: GemSystem;
  /** Hit flash and hurt shake; public for `state().feel`. */
  feel!: FeelSystem;
  /** Floating damage numbers; public for `state().feel` and the bench. */
  damageNumbers!: DamageNumberSystem;
  progression!: ProgressionSystem;
  passives!: PassiveSystem;
  /** The single pause mechanism: level-up, Esc and tab blur all go through it. */
  pauseState!: PauseState;
  /** Set when the run ends; null while it is running. */
  runSummary: RunSummary | null = null;
  private controller!: PlayerController;
  private spawner!: Spawner;
  /** The HUD; public so `state().hud` can read what it shows. */
  hud!: Hud;
  /** Reused every frame by refreshHud (no allocation in update). */
  private readonly hudValues: HudValues = {
    elapsedMs: 0,
    hp: 0,
    maxHp: 1,
    level: 1,
    xp: 0,
    xpToNext: 1,
    kills: 0,
  };
  private bg!: Phaser.GameObjects.TileSprite;
  private skipNextUpdate = true;
  private runEnded = false;
  /** True once any boss has been killed this run (the win condition). */
  private bossKilled = false;
  /** Counters seen by the last audio check, to play one sound per new shot, pulse or boss spawn. */
  private lastShotCount = 0;
  private lastPulseCount = 0;
  private lastBossSpawns = 0;

  constructor() {
    super(SCENE_KEYS.game);
  }

  /**
   * Runs on every (re)start of the scene. Phaser reuses this instance on restart and does not rerun
   * field initializers, so every per-run field is reset here.
   */
  create(): void {
    this.clock = createRunClock();
    this.skipNextUpdate = true;
    this.kills = 0;
    this.runSummary = null;
    this.runEnded = false;
    this.bossKilled = false;
    this.lastShotCount = 0;
    this.lastPulseCount = 0;
    this.lastBossSpawns = 0;
    const audio = getAudio();
    audio?.resetRun();
    audio?.playMusic('battle');
    this.bg = this.add
      .tileSprite(0, 0, this.scale.width, this.scale.height, TEXTURE_KEYS.ground)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(-10);
    this.player = new Player(this, 0, 0).setDepth(1);
    this.controller = new PlayerController(this, this.player);
    this.controller.update();
    const cam = this.cameras.main;
    cam.startFollow(this.player, false, 1, 1);
    // NEAREST sprites at a fractional scroll shimmer against the whole-pixel ground; render only.
    cam.setRoundPixels(true);
    cam.on(Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, this.syncBackground);

    // The Arcade World is rebuilt on restart, so colliders are created here and never cached.
    const options = getRunOptions();
    this.enemies = new EnemySystem(this, this.player, options.enemyPoolSize);
    this.feel = new FeelSystem(cam, this.enemies);
    this.damageNumbers = new DamageNumberSystem(this);
    this.spawner = new Spawner(this.enemies);
    this.weapons = new WeaponSystem(
      this,
      this.player,
      this.enemies,
      getProjectilePoolSize(),
      this.damageEnemy,
      () => this.runEnded,
    );
    // Creation order is fixed for determinism: player-enemy overlap, enemy self-collider, then
    // projectile-enemy overlap.
    this.physics.add.overlap(this.player, this.enemies.group, this.onEnemyContact);
    if (options.separation === 'arcade') {
      this.physics.add.collider(this.enemies.group, this.enemies.group);
    }
    this.physics.add.overlap(this.weapons.group, this.enemies.group, this.onProjectileHit);
    this.gems = new GemSystem(this, this.player, WORLD.gemPoolSize);
    this.passives = new PassiveSystem(this.player, this.weapons, this.gems);
    this.progression = new ProgressionSystem(this.weapons, this.passives, this.player);
    this.pauseState = createPauseState();
    this.hud = new Hud(this);
    // The first update() is skipped and tests read the HUD before any step, so fill it now.
    this.refreshLoadout();
    this.refreshHud();

    this.input.keyboard!.on('keydown-ESC', this.onEscape);
    // The game-level emitter outlives this scene, so these two are removed on SHUTDOWN below.
    this.game.events.on(Phaser.Core.Events.BLUR, this.onBlur);
    this.game.events.on(Phaser.Core.Events.HIDDEN, this.onBlur);

    this.events.on(Phaser.Scenes.Events.PRE_UPDATE, this.onPreUpdate);
    // Phaser does not clear listeners on scene.events at shutdown, so remove ours.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      cam.off(Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, this.syncBackground);
      this.events.off(Phaser.Scenes.Events.PRE_UPDATE, this.onPreUpdate);
      this.game.events.off(Phaser.Core.Events.BLUR, this.onBlur);
      this.game.events.off(Phaser.Core.Events.HIDDEN, this.onBlur);
      this.enemies.destroy();
      this.weapons.destroy();
      this.gems.destroy();
      this.damageNumbers.destroy();
    });
  }

  private readonly syncBackground = (cam: Phaser.Cameras.Scene2D.Camera): void => {
    // Whole pixels keep the NEAREST ground tiles crisp and aligned with the roundPixels camera.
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
    if (this.player.tryDamage(enemy.def.contactDamage, this.clock.elapsedMs)) {
      this.feel.hurtShake();
      getAudio()?.playSfx('hurt', this.clock.elapsedMs);
    }
    this.checkOutcome();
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
    // A boss-only bolt flies through regular enemies: no hit is registered, so it keeps going.
    if (!projectileMayHit(projectile.bossOnly, enemy === this.enemies.boss)) return;
    // A bolt hits each enemy life once; a pooled enemy gets a new life id on every spawn.
    if (projectile.hasHit(enemy.lifeId)) return;
    projectile.registerHit(enemy.lifeId);
    this.damageEnemy(enemy, projectile.damage);
  };

  /**
   * The one kill path for every weapon (Bolt, Orbit, Pulse): applies damage, and on a kill releases
   * the enemy, counts it, and either drops its gem or (boss) wins the run. Ignored after the run ended.
   */
  private readonly damageEnemy = (enemy: Enemy, amount: number): void => {
    if (this.runEnded || !enemy.active) return;
    // Before takeDamage: a kill releases the sprite. A killed enemy's flash is cleared on respawn.
    const nowMs = this.clock.elapsedMs;
    this.damageNumbers.show(
      enemy.x,
      enemy.y - enemy.def.radius,
      amount,
      enemy === this.enemies.boss,
      nowMs,
    );
    this.feel.flashEnemy(enemy, nowMs);
    if (enemy.takeDamage(amount)) {
      const deathX = enemy.x;
      const deathY = enemy.y;
      const xp = enemy.def.xp;
      const isBoss = enemy.def.id === 'boss';
      this.enemies.kill(enemy);
      this.kills++;
      if (isBoss) {
        // The boss drops no gem and ends the run as a win (the win jingle plays from endRun).
        this.bossKilled = true;
        this.checkOutcome();
      } else {
        getAudio()?.playSfx('kill', nowMs);
        this.gems.drop(deathX, deathY, xp);
      }
    } else {
      getAudio()?.playSfx('hit', nowMs);
    }
  };

  /** Current player level. */
  get level(): number {
    return this.progression.progression.level;
  }

  /**
   * Adds XP and opens the level-up overlay if that gained a level. Called for collected gems and
   * by the `__test.grantXp` hook.
   */
  grantXp(amount: number): void {
    const levelUpPending = this.progression.addXp(amount);
    // Game may pause before its update() runs again, so refresh the HUD now.
    this.refreshHud();
    if (levelUpPending) this.pauseRun('levelUp');
  }

  /**
   * The only pause path (dev-plan rule 9). Ignored after the run ended or while already paused.
   * scene.pause() and launch() are queued, so no extra Game frame runs after the request.
   */
  private pauseRun(reason: PauseReason): void {
    if (this.runEnded || !this.pauseState.pause(reason)) return;
    // A shake running when Game freezes would leave the world offset under the overlay.
    this.feel.stopShake();
    if (reason === 'levelUp') getAudio()?.playSfx('levelUp', this.clock.elapsedMs);
    this.scene.launch(reason === 'levelUp' ? SCENE_KEYS.levelUp : SCENE_KEYS.pause);
    this.scene.pause();
  }

  /**
   * The only resume path. Called by the overlays. XP granted while the Esc pause was open can
   * leave level-ups pending, so those re-open the level-up overlay straight away.
   */
  resumeRun(reason: PauseReason): void {
    if (!this.pauseState.resume(reason)) return;
    this.scene.stop(reason === 'levelUp' ? SCENE_KEYS.levelUp : SCENE_KEYS.pause);
    this.scene.resume();
    if (this.progression.pendingLevelUps > 0) this.pauseRun('levelUp');
  }

  /**
   * Applies level-up card `index` (from the LevelUp scene or `__test.pickUpgrade`). Error unless a
   * level-up is open; RangeError for a bad index. More pending level-ups keep the overlay open with
   * new cards; otherwise the run resumes.
   */
  chooseUpgrade(index: number): void {
    if (this.pauseState.reason !== 'levelUp') throw new Error('No level-up is open');
    const moreToPick = this.progression.choose(index);
    getAudio()?.playSfx('select', this.clock.elapsedMs);
    if (moreToPick) this.events.emit('choices-changed');
    else this.resumeRun('levelUp');
    // Game is paused, so its update() will not refresh the HUD.
    this.refreshLoadout();
    this.refreshHud();
  }

  private refreshHud(): void {
    const { level, xp, xpToNext } = this.progression.progression;
    const values = this.hudValues;
    values.elapsedMs = this.clock.elapsedMs;
    values.hp = this.player.health.hp;
    values.maxHp = this.player.health.maxHp;
    values.level = level;
    values.xp = xp;
    values.xpToNext = xpToNext;
    values.kills = this.kills;
    this.hud.update(values);
  }

  /**
   * Rewrites the HUD's weapons and passives lines from the owned levels, in catalog order.
   * Allocates (strings, entry lists): call at run start and after picks, not per frame.
   */
  refreshLoadout(): void {
    const weaponLevels = this.weapons.ownedLevels();
    const passiveLevels = this.passives.levels() as Record<string, number>;
    const weaponEntries: LoadoutEntry[] = [];
    const passiveEntries: LoadoutEntry[] = [];
    for (const upgrade of UPGRADES) {
      if (upgrade.kind === 'weapon') {
        weaponEntries.push({ name: upgrade.name, level: weaponLevels[upgrade.id] ?? 0 });
      } else {
        passiveEntries.push({ name: upgrade.name, level: passiveLevels[upgrade.id] ?? 0 });
      }
    }
    this.hud.setLoadout(formatLoadout(weaponEntries), formatLoadout(passiveEntries));
  }

  /** Ignores key auto-repeat: holding Esc must not toggle the pause overlay. */
  private readonly onEscape = (event: KeyboardEvent): void => {
    if (event.repeat) return;
    this.pauseRun('menu');
  };

  /** Window blur or tab hidden: same Pause overlay as Esc; stays paused until Esc. */
  private readonly onBlur = (): void => {
    this.pauseRun('menu');
  };

  /** Ends the run if the player died, the boss was killed or time ran out (priority in decideOutcome). */
  private checkOutcome(): void {
    if (this.runEnded) return;
    const outcome = decideOutcome(
      this.player.health.dead,
      this.bossKilled,
      this.clock.elapsedMs,
      RUN_LENGTH_MS,
    );
    if (outcome !== null) this.endRun(outcome);
  }

  /**
   * Freezes the run and opens the GameOver overlay. pause() and launch() are queued until the next
   * game step, so this frame's update() still runs: it checks `runEnded`.
   */
  private endRun(outcome: RunOutcome): void {
    this.runEnded = true;
    this.pauseState.end();
    this.runSummary = {
      timeMs: this.clock.elapsedMs,
      kills: this.kills,
      level: this.level,
      outcome,
    };
    this.feel.stopShake();
    const audio = getAudio();
    audio?.stopMusic();
    audio?.playSfx(outcome === 'won' ? 'win' : 'lose', this.clock.elapsedMs);
    this.player.setVelocity(0, 0);
    this.weapons.hideEffects();
    // update() returns early on the end frame, so refresh the frozen HUD here.
    this.refreshHud();
    this.scene.launch(SCENE_KEYS.gameOver, this.runSummary);
    this.scene.pause();
  }

  override update(_t: number, delta: number): void {
    if (this.skipNextUpdate) {
      this.skipNextUpdate = false;
      return;
    }
    if (this.runEnded) return;
    const tickedFrames = this.clock.advance(delta);
    this.checkOutcome();
    // No spawns or pickups on the frame the run ended (time-up keeps elapsedMs at the limit).
    if (this.runEnded) return;
    this.weapons.updateAreaWeapons(tickedFrames, this.clock.elapsedMs);
    // A boss kill by Orbit or Pulse ends the run.
    if (this.runEnded) return;
    this.feel.update(this.clock.elapsedMs);
    this.damageNumbers.update(this.clock.elapsedMs);
    this.spawner.update(tickedFrames, this.clock.frames, this.clock.elapsedMs);
    this.playEventSounds();
    // After physics and the runEnded check: a death in the same frame wins over a level-up.
    this.gems.update(tickedFrames);
    const collectedXp = this.gems.collect();
    if (collectedXp > 0) {
      getAudio()?.playSfx('pickup', this.clock.elapsedMs);
      this.grantXp(collectedXp);
    }
    this.refreshHud();
  }

  /**
   * Plays the sounds of events that happen inside systems: a new shot (Bolt fires on PRE_UPDATE), a
   * new Pulse, and the boss spawning (switches the music to the boss track). Compares counters, so
   * each event plays once however many happened in the frame. Reads state only, never changes it.
   */
  private playEventSounds(): void {
    const audio = getAudio();
    if (audio === null) return;
    const nowMs = this.clock.elapsedMs;
    const shots = this.weapons.shotCount;
    if (shots > this.lastShotCount) audio.playSfx('shoot', nowMs);
    this.lastShotCount = shots;
    const pulses = this.weapons.pulseCount();
    if (pulses > this.lastPulseCount) audio.playSfx('pulse', nowMs);
    this.lastPulseCount = pulses;
    const bossSpawns = this.enemies.bossSpawns;
    if (bossSpawns > this.lastBossSpawns) {
      audio.playSfx('bossSpawn', nowMs);
      audio.playMusic('boss');
    }
    this.lastBossSpawns = bossSpawns;
  }
}
