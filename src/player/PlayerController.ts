import Phaser from 'phaser';
import { FACING_DEAD_ZONE_PX } from '../data/art';
import type { Player } from './Player';
import { faceFlipX } from './rules/facing';
import { moveDirection } from './rules/movement';
import type { Vec2 } from '../shared/vec2';
import { getMoveOverride } from '../run/runOverrides';

type WasdKeys = Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key>;

/**
 * Turns WASD / arrow keys (or the test move override) into the player's velocity and facing.
 * Runs on PRE_UPDATE, before Arcade integrates.
 */
export class PlayerController {
  private readonly wasd: WasdKeys;
  private readonly arrows: Phaser.Types.Input.Keyboard.CursorKeys;
  private readonly direction: Vec2 = { x: 0, y: 0 };
  private readonly body: Phaser.Physics.Arcade.Body;

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
  ) {
    const keyboard = scene.input.keyboard!;
    const keyCodes = Phaser.Input.Keyboard.KeyCodes;
    this.wasd = keyboard.addKeys({
      up: keyCodes.W,
      down: keyCodes.S,
      left: keyCodes.A,
      right: keyCodes.D,
    }) as WasdKeys;
    this.arrows = keyboard.createCursorKeys();
    this.body = player.body as Phaser.Physics.Arcade.Body;
  }

  /**
   * Sets the velocity and facing for run-clock time `nowMs`. A stunned player stands still (aim and
   * facing stay); a slowed one moves at the slowed speed.
   */
  readonly update = (nowMs: number): void => {
    if (this.player.statuses.isStunned(nowMs)) {
      this.body.setVelocity(0, 0);
      return;
    }
    const wasd = this.wasd;
    const arrows = this.arrows;
    const override = getMoveOverride();
    const direction = moveDirection(
      arrows.left.isDown || wasd.left.isDown,
      arrows.right.isDown || wasd.right.isDown,
      arrows.up.isDown || wasd.up.isDown,
      arrows.down.isDown || wasd.down.isDown,
      override.x,
      override.y,
      this.direction,
    );
    this.updateAim(direction);
    const speed = this.player.speed * this.player.statuses.speedFactor(nowMs);
    this.body.setVelocity(direction.x * speed, direction.y * speed);
    // Sign of x scaled to the dead zone edge: any horizontal input turns, vertical-only keeps facing.
    const facesRight = this.player.character.art.facesRight;
    this.player.setFlipX(
      faceFlipX(FACING_DEAD_ZONE_PX * Math.sign(direction.x), facesRight, this.player.flipX),
    );
  };

  /**
   * Keeps the aim as the last non-zero move direction, as a unit vector (the override may be
   * shorter than 1). No allocation.
   */
  private updateAim(direction: Readonly<Vec2>): void {
    const length = Math.hypot(direction.x, direction.y);
    if (length === 0) return;
    this.player.movedOnce = true;
    this.player.aimX = direction.x / length;
    this.player.aimY = direction.y / length;
  }
}
