import Phaser from 'phaser';
import type { Player } from '../entities/Player';
import { moveDirection, type Vec2 } from '../logic/movement';
import { getMoveOverride } from './moveInput';

type WasdKeys = Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key>;

export class PlayerController {
  private readonly keys: WasdKeys;
  private readonly cursors: Phaser.Types.Input.Keyboard.CursorKeys;
  private readonly dir: Vec2 = { x: 0, y: 0 };
  private readonly body: Phaser.Physics.Arcade.Body;

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
  ) {
    const kb = scene.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = kb.addKeys({ up: K.W, down: K.S, left: K.A, right: K.D }) as WasdKeys;
    this.cursors = kb.createCursorKeys();
    this.body = player.body as Phaser.Physics.Arcade.Body;
  }

  readonly update = (): void => {
    const k = this.keys;
    const c = this.cursors;
    const o = getMoveOverride();
    const d = moveDirection(
      c.left.isDown || k.left.isDown,
      c.right.isDown || k.right.isDown,
      c.up.isDown || k.up.isDown,
      c.down.isDown || k.down.isDown,
      o.x,
      o.y,
      this.dir,
    );
    this.body.setVelocity(d.x * this.player.speed, d.y * this.player.speed);
  };
}
