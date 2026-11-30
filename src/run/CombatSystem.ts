import type Phaser from 'phaser';
import { getAudio } from '../audio/AudioDirector';
import type { Enemy } from '../enemies/Enemy';
import type { EnemySystem } from '../enemies/EnemySystem';
import type { DamageNumberSystem } from '../feel/DamageNumberSystem';
import type { FeelSystem } from '../feel/FeelSystem';
import type { Player } from '../player/Player';
import type { GemSystem } from '../progression/GemSystem';
import { projectileMayHit } from '../skills/rules/targeting';
import type { Projectile } from '../skills/kinds/projectile/Projectile';
import type { RunClock } from './rules/runClock';

/** The parts of the run combat works with. Created once per run by GameScene. */
export interface CombatParts {
  readonly clock: RunClock;
  readonly player: Player;
  readonly enemies: EnemySystem;
  readonly gems: GemSystem;
  readonly feel: FeelSystem;
  readonly damageNumbers: DamageNumberSystem;
  /** True once the run has ended; every hit after that is ignored. */
  readonly isRunEnded: () => boolean;
  /** Asks the run to end if the player died or the boss was killed. */
  readonly checkOutcome: () => void;
}

/**
 * Resolves every hit in a run: enemy contact damage to the player, projectile hits on enemies, and
 * `damageEnemy`, the one damage and kill path that every skill uses.
 */
export class CombatSystem {
  /** Enemies killed this run. */
  kills = 0;
  /** True once any boss has been killed this run (the win condition). */
  bossKilled = false;

  constructor(private readonly parts: CombatParts) {}

  /** Player–enemy overlap callback (fires during the physics update, after movement). */
  readonly onEnemyContact: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback = (
    _playerObject,
    enemyObject,
  ): void => {
    const { player, clock, feel, isRunEnded, checkOutcome } = this.parts;
    if (isRunEnded()) return;
    const enemy = enemyObject as unknown as Enemy;
    if (player.tryDamage(enemy.def.contactDamage, clock.elapsedMs)) {
      feel.hurtShake();
      getAudio().playSfx('hurt', clock.elapsedMs);
    }
    checkOutcome();
  };

  /**
   * Projectile–enemy overlap callback. Phaser's collideGroupVsGroup passes the first group's child,
   * then the second's (World.collideSpriteVsGroup: bodyA.gameObject, bodyB.gameObject), so the
   * arguments are (projectile, enemy). Releasing either body here is safe: separate() skips pairs
   * with a disabled body. Hits on the frame the player dies are dropped.
   */
  readonly onProjectileHit: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback = (
    projectileObject,
    enemyObject,
  ): void => {
    if (this.parts.isRunEnded()) return;
    const projectile = projectileObject as unknown as Projectile;
    const enemy = enemyObject as unknown as Enemy;
    if (!projectile.active || !enemy.active) return;
    // A boss-only bolt flies through regular enemies: no hit is registered, so it keeps going.
    if (!projectileMayHit(projectile.bossOnly, enemy === this.parts.enemies.boss)) return;
    // A bolt hits each enemy life once; a pooled enemy gets a new life id on every spawn.
    if (projectile.hasHit(enemy.lifeId)) return;
    projectile.registerHit(enemy.lifeId);
    this.damageEnemy(enemy, projectile.damage);
  };

  /**
   * Damages `enemy` by `amount` (every skill comes through here). Shows the damage number and the
   * hit flash; on a kill releases the enemy, counts it, and either drops its gem or, for the boss,
   * ends the run as a win. Ignored after the run ended or for an inactive enemy.
   */
  readonly damageEnemy = (enemy: Enemy, amount: number): void => {
    const { clock, enemies, gems, feel, damageNumbers, isRunEnded, checkOutcome } = this.parts;
    if (isRunEnded() || !enemy.active) return;
    const nowMs = clock.elapsedMs;
    // Before takeDamage: a kill releases the sprite. A killed enemy's flash is cleared on respawn.
    const isBoss = enemy === enemies.boss;
    damageNumbers.show(enemy.x, enemy.y - enemy.def.radius, amount, isBoss, nowMs);
    feel.flashEnemy(enemy, nowMs);
    if (!enemy.takeDamage(amount)) {
      getAudio().playSfx('hit', nowMs);
      return;
    }
    const deathX = enemy.x;
    const deathY = enemy.y;
    const xp = enemy.def.xp;
    enemies.kill(enemy);
    this.kills++;
    if (isBoss) {
      // The boss drops no gem and ends the run as a win (the win jingle plays when the run ends).
      this.bossKilled = true;
      checkOutcome();
    } else {
      getAudio().playSfx('kill', nowMs);
      gems.drop(deathX, deathY, xp);
    }
  };
}
