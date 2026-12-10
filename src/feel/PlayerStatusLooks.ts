import type Phaser from 'phaser';
import { PLAYER_STATUS_LOOK } from '../data/feel';
import type { Player } from '../player/Player';
import { PLAYER_STATUS_IDS, type PlayerStatusId } from '../player/rules/PlayerStatuses';
import { registerPool } from '../shared/poolRegistry';
import { PLAYER_STATUS_TEXTURE_KEYS, STUN_STAR_TEXTURE_KEYS } from '../shared/textureKeys';

/** Above the player sprite (1) so the icons are never hidden by it. */
const ICON_DEPTH = 2;

/** Texture key of each status icon, by status. Stun reuses the first stun star frame. */
const ICON_TEXTURES: Readonly<Record<PlayerStatusId, string>> = {
  slow: PLAYER_STATUS_TEXTURE_KEYS.slow,
  stun: STUN_STAR_TEXTURE_KEYS[0]!,
  burn: PLAYER_STATUS_TEXTURE_KEYS.burn,
  curse: PLAYER_STATUS_TEXTURE_KEYS.curse,
};

/**
 * Temporary look of the player's statuses (render only): one icon per active status in a centred
 * row above the player, in the fixed status order, and a fire tint while burning. The four icons
 * are created once; an icon is shown by position and visibility only. This is the only system
 * that tints the player sprite (`TimedBonuses.isPlayerTinted` ignores this tint).
 */
export class PlayerStatusLooks {
  private readonly icons: Phaser.GameObjects.Image[] = [];
  private burnTinted = false;

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
  ) {
    for (let slot = 0; slot < PLAYER_STATUS_LOOK.iconPoolSize; slot++) {
      this.icons.push(
        scene.add
          .image(0, 0, ICON_TEXTURES[PLAYER_STATUS_IDS[slot]!])
          .setOrigin(0.5, 1)
          .setDepth(ICON_DEPTH)
          .setVisible(false),
      );
    }
    registerPool({
      name: 'playerStatusIcons',
      active: () => this.visibleCount(),
      total: () => this.icons.length,
    });
  }

  /** Refreshes the icon row and the burn tint for run-clock time `nowMs`. Runs on POST_UPDATE. No allocation. */
  update(nowMs: number): void {
    const { player } = this;
    const statuses = player.statuses;
    let activeCount = 0;
    for (let slot = 0; slot < PLAYER_STATUS_IDS.length; slot++) {
      if (statuses.isActive(PLAYER_STATUS_IDS[slot]!, nowMs)) activeCount++;
    }
    const rowLeftX = player.x - ((activeCount - 1) * PLAYER_STATUS_LOOK.iconSpacingPx) / 2;
    const bottomY = player.y - player.displayHeight / 2 - PLAYER_STATUS_LOOK.iconGapPx;
    let shown = 0;
    for (let slot = 0; slot < PLAYER_STATUS_IDS.length; slot++) {
      const icon = this.icons[slot]!;
      if (!statuses.isActive(PLAYER_STATUS_IDS[slot]!, nowMs)) {
        if (icon.visible) icon.setVisible(false);
        continue;
      }
      icon.setPosition(rowLeftX + shown * PLAYER_STATUS_LOOK.iconSpacingPx, bottomY);
      icon.setVisible(true);
      shown++;
    }
    this.updateBurnTint(statuses.isActive('burn', nowMs));
  }

  /** Hides the icons and drops the burn tint (the run ended, a stage jump). */
  hide(): void {
    for (let slot = 0; slot < this.icons.length; slot++) this.icons[slot]!.setVisible(false);
    this.updateBurnTint(false);
  }

  /** Drops the pool references; the display list destroys the images with the scene. */
  destroy(): void {
    this.icons.length = 0;
  }

  private updateBurnTint(isBurning: boolean): void {
    if (isBurning === this.burnTinted) return;
    this.burnTinted = isBurning;
    if (isBurning) this.player.setTint(PLAYER_STATUS_LOOK.burnTint);
    else this.player.clearTint();
  }

  private visibleCount(): number {
    let count = 0;
    for (let slot = 0; slot < this.icons.length; slot++) {
      if (this.icons[slot]!.visible) count++;
    }
    return count;
  }
}
