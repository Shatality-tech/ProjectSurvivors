import type Phaser from 'phaser';
import { FIRE_WALL_LOOK } from '../data/feel';
import type { FireWallSystem } from '../enemies/FireWallSystem';
import { registerPool } from '../shared/poolRegistry';
import { FIRE_WALL_PILLAR_TEXTURE_KEY } from '../shared/textureKeys';

/** Above the telegraph (-0.5), below the enemies (0). */
const WALL_DEPTH = -0.4;

/** Where along the wall (as a fraction of its length from the centre) each pillar stands. */
const PILLAR_OFFSETS: readonly number[] = [-1 / 3, 0, 1 / 3];

/**
 * Temporary look of the Fire Walls: three flame pillars along each wall that flicker. Render only.
 * One pool of images created once (walls x pillars); a wall's pillars show while its record is
 * active. The flicker comes from the run clock, so it freezes with the run and needs no RNG.
 */
export class FireWallLooks {
  private readonly pillars: Phaser.GameObjects.Image[] = [];

  constructor(
    scene: Phaser.Scene,
    private readonly fireWalls: FireWallSystem,
  ) {
    const total = fireWalls.records.length * FIRE_WALL_LOOK.pillarsPerWall;
    for (let index = 0; index < total; index++) {
      this.pillars.push(
        scene.add
          .image(0, 0, FIRE_WALL_PILLAR_TEXTURE_KEY)
          .setOrigin(0.5, 0.85)
          .setDepth(WALL_DEPTH)
          .setVisible(false),
      );
    }
    registerPool({
      name: 'fireWalls',
      active: () => this.visibleCount(),
      total: () => this.pillars.length,
    });
  }

  /** Places and flickers the pillars of every active wall for run-clock time `nowMs`. Runs on POST_UPDATE. No allocation. */
  update(nowMs: number): void {
    const records = this.fireWalls.records;
    const perWall = FIRE_WALL_LOOK.pillarsPerWall;
    for (let wallIndex = 0; wallIndex < records.length; wallIndex++) {
      const wall = records[wallIndex]!;
      for (let pillarIndex = 0; pillarIndex < perWall; pillarIndex++) {
        const image = this.pillars[wallIndex * perWall + pillarIndex]!;
        if (!wall.active) {
          if (image.visible) image.setVisible(false);
          continue;
        }
        const { rect } = wall;
        const along = PILLAR_OFFSETS[pillarIndex]! * rect.halfLength * 2;
        image.setPosition(rect.centerX + rect.axisX * along, rect.centerY + rect.axisY * along);
        image.setAlpha(this.flickerAlpha(nowMs, pillarIndex));
        image.setVisible(true);
      }
    }
  }

  /** Hides every pillar (stage clear, stage jump, run end). */
  hide(): void {
    for (let index = 0; index < this.pillars.length; index++)
      this.pillars[index]!.setVisible(false);
  }

  /** Drops the pool references; the display list destroys the images with the scene. */
  destroy(): void {
    this.pillars.length = 0;
  }

  private visibleCount(): number {
    let count = 0;
    for (let index = 0; index < this.pillars.length; index++) {
      if (this.pillars[index]!.visible) count++;
    }
    return count;
  }

  /** Swings between the two alphas on the flicker period; each pillar is a third of a period apart. */
  private flickerAlpha(nowMs: number, pillarIndex: number): number {
    const phase = (nowMs / FIRE_WALL_LOOK.flickerPeriodMs + pillarIndex / 3) * 2 * Math.PI;
    const swing = (Math.sin(phase) + 1) / 2;
    const { flickerAlphaMin, flickerAlphaMax } = FIRE_WALL_LOOK;
    return flickerAlphaMin + (flickerAlphaMax - flickerAlphaMin) * swing;
  }
}
