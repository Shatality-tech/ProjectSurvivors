import Phaser from 'phaser';
import { ENEMIES } from '../data/enemies';
import { GEM } from '../data/gems';
import { PLAYER, PLAYER_COLOR } from '../data/player';
import { WEAPONS } from '../data/weapons';
import { getStartWithMenu } from '../systems/runOptions';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    const g = this.make.graphics({}, false);
    const r = PLAYER.radius;
    g.fillStyle(PLAYER_COLOR, 1);
    g.fillCircle(r, r, r - 1);
    g.lineStyle(2, 0x8a7a2a, 1);
    g.strokeCircle(r, r, r - 1);
    g.generateTexture('player', 2 * r, 2 * r);
    g.clear();

    // Enemy textures are exactly 2r x 2r so the circular body offset (0, 0) centres on the sprite.
    for (const def of Object.values(ENEMIES)) {
      g.fillStyle(def.color, 1);
      g.fillCircle(def.radius, def.radius, def.radius - 1);
      g.lineStyle(2, 0x000000, 0.5);
      g.strokeCircle(def.radius, def.radius, def.radius - 1);
      g.generateTexture(`enemy-${def.id}`, 2 * def.radius, 2 * def.radius);
      g.clear();
    }

    // Weapon textures are 2r x 2r, so a circular body at offset 0 (projectiles) centres on the sprite.
    for (const def of Object.values(WEAPONS)) {
      const size = 2 * def.radius;
      if (def.kind === 'projectile') {
        g.fillStyle(def.color, 1);
        g.fillCircle(def.radius, def.radius, def.radius);
        g.generateTexture(`projectile-${def.id}`, size, size);
      } else if (def.kind === 'orbit') {
        g.fillStyle(def.color, 1);
        g.fillCircle(def.radius, def.radius, def.radius - 1);
        g.lineStyle(1, 0x20242c, 1);
        g.strokeCircle(def.radius, def.radius, def.radius - 1);
        g.generateTexture('orbit-blade', size, size);
      } else {
        // Stroke inside the edge (r - 2, 3 px wide) so the ring is not clipped by the texture.
        g.lineStyle(3, def.color, 1);
        g.strokeCircle(def.radius, def.radius, def.radius - 2);
        g.generateTexture('pulse-ring', size, size);
      }
      g.clear();
    }

    g.fillStyle(GEM.color, 1);
    g.fillCircle(GEM.radius, GEM.radius, GEM.radius);
    g.generateTexture('gem', 2 * GEM.radius, 2 * GEM.radius);
    g.clear();

    g.fillStyle(0x2b2f3a, 1);
    g.fillRect(0, 0, 64, 64);
    g.fillStyle(0x1f222b, 1);
    g.fillRect(0, 0, 64, 1);
    g.fillRect(0, 0, 1, 64);
    g.fillStyle(0x3a3f4d, 1);
    g.fillRect(14, 22, 2, 2);
    g.fillRect(40, 10, 2, 2);
    g.fillRect(48, 46, 3, 3);
    g.generateTexture('ground', 64, 64);
    g.destroy();

    this.scene.start(getStartWithMenu() ? 'Menu' : 'Game');
  }
}
