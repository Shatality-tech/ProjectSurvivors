import Phaser from 'phaser';
import { PICKUPS, PICKUP_TUNING, type PickupKind } from '../data/pickups';
import { registerPool } from '../shared/poolRegistry';
import { gameRng } from '../shared/rng';
import { TEXTURE_KEYS } from '../shared/textureKeys';
import type { Player } from '../player/Player';
import { Pickup, type FloorItemKind } from './Pickup';
import { pickKind, rollKillDrop, type PickupWeight } from './rules/pickups';

/** What the run does when the player touches something on the floor. */
export interface PickupHooks {
  /** A pickup was collected (already released): apply its effect. */
  readonly applyPickup: (kind: PickupKind) => void;
  /** A chest was opened (already released and its pickup dropped): open the chest pick. */
  readonly openChest: () => void;
}

/** The drop table in `PICKUPS` order, built once. */
const DROP_TABLE: readonly PickupWeight[] = (Object.keys(PICKUPS) as PickupKind[]).map((kind) => ({
  kind,
  weight: PICKUPS[kind].weight,
}));

/**
 * Owns the floor pickups and the treasure chests: two pools, drops (kill roll, chest, test hook)
 * and the distance-check collection. They never despawn by time and have no physics bodies.
 */
export class PickupSystem {
  private readonly pickupGroup: Phaser.GameObjects.Group;
  private readonly chestGroup: Phaser.GameObjects.Group;
  /** A pickup is collected when its centre is within this squared distance of the player's. */
  private readonly pickupReachSquared: number;
  private readonly chestReachSquared: number;

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    private readonly hooks: PickupHooks,
  ) {
    const playerRadius = player.character.stats.radius;
    const pickupReach = playerRadius + PICKUP_TUNING.pickupRadius;
    const chestReach = playerRadius + PICKUP_TUNING.chestRadius;
    this.pickupReachSquared = pickupReach * pickupReach;
    this.chestReachSquared = chestReach * chestReach;
    this.pickupGroup = createPool(scene, PICKUP_TUNING.pickupPoolSize, PICKUPS.redPotion.texture);
    this.chestGroup = createPool(scene, PICKUP_TUNING.chestPoolSize, TEXTURE_KEYS.chest);
    registerPool({
      name: 'pickups',
      active: () => this.pickupGroup.countActive(true),
      total: () => this.pickupGroup.getLength(),
    });
    registerPool({
      name: 'chests',
      active: () => this.chestGroup.countActive(true),
      total: () => this.chestGroup.getLength(),
    });
  }

  /**
   * Drops a pickup of `kind`, or a chest for 'chest', at (x, y). A full pool skips the drop (a
   * pickup is never merged or recycled).
   */
  drop(kind: FloorItemKind, x: number, y: number): void {
    const group = kind === 'chest' ? this.chestGroup : this.pickupGroup;
    const item = group.getFirstDead(false) as Pickup | null;
    if (item === null) return;
    const textureKey = kind === 'chest' ? TEXTURE_KEYS.chest : PICKUPS[kind].texture;
    item.drop(kind, textureKey, x, y);
  }

  /**
   * A regular enemy died at (x, y): one draw on the `pickups` stream for the drop chance and, on a
   * hit, a second for the kind. The draws happen even when the pool is full, so the stream does
   * not depend on how many pickups lie around.
   */
  rollKillDrop(x: number, y: number): void {
    const rng = gameRng('pickups');
    if (!rollKillDrop(rng.next(), PICKUP_TUNING.killDropChance)) return;
    this.drop(pickKind(DROP_TABLE, rng.next()), x, y);
  }

  /**
   * Collects what the player touches. Call after physics, once per frame. Pickups are collected
   * first, then chests, both in pool order. The test switch that stops gem pickup does not apply:
   * floor pickups and chests are collected regardless. No allocation.
   */
  collect(): void {
    const playerX = this.player.x;
    const playerY = this.player.y;
    const pickups = this.pickupGroup.getChildren() as Pickup[];
    for (let i = 0; i < pickups.length; i++) {
      const pickup = pickups[i]!;
      if (!pickup.active || !touches(pickup, playerX, playerY, this.pickupReachSquared)) continue;
      const kind = pickup.kind;
      pickup.release();
      // Pickups only ever hold the five kinds; 'chest' lives in its own pool.
      if (kind !== 'chest') this.hooks.applyPickup(kind);
    }
    const chests = this.chestGroup.getChildren() as Pickup[];
    for (let i = 0; i < chests.length; i++) {
      const chest = chests[i]!;
      if (!chest.active || !touches(chest, playerX, playerY, this.chestReachSquared)) continue;
      const chestX = chest.x;
      const chestY = chest.y;
      chest.release();
      this.openChestAt(chestX, chestY);
    }
  }

  /** Releases every pickup and chest (the `setStage` jump). */
  releaseAll(): void {
    releaseGroup(this.pickupGroup);
    releaseGroup(this.chestGroup);
  }

  /** Active pickups in pool order, as `{ kind, x, y }`. Allocates: `state()` only. */
  listPickups(): { kind: PickupKind; x: number; y: number }[] {
    const list: { kind: PickupKind; x: number; y: number }[] = [];
    for (const pickup of this.pickupGroup.getChildren() as Pickup[]) {
      if (pickup.active && pickup.kind !== 'chest') {
        list.push({ kind: pickup.kind, x: pickup.x, y: pickup.y });
      }
    }
    return list;
  }

  /** Active chests in pool order, as `{ x, y }`. Allocates: `state()` only. */
  listChests(): { x: number; y: number }[] {
    const list: { x: number; y: number }[] = [];
    for (const chest of this.chestGroup.getChildren() as Pickup[]) {
      if (chest.active) list.push({ x: chest.x, y: chest.y });
    }
    return list;
  }

  /** Called from the scene's SHUTDOWN. Destroys both pools (a plain group does not destroy its children on its own). */
  destroy(): void {
    this.pickupGroup.destroy(true);
    this.chestGroup.destroy(true);
  }

  /** A chest at (x, y) opened: its pickup (one draw on the `pickups` stream) lands below it, then the pick opens. */
  private openChestAt(x: number, y: number): void {
    this.drop(
      pickKind(DROP_TABLE, gameRng('pickups').next()),
      x,
      y + PICKUP_TUNING.chestPickupOffsetY,
    );
    this.hooks.openChest();
  }
}

/** True when `item` is within the squared reach of (x, y). */
function touches(item: Pickup, x: number, y: number, reachSquared: number): boolean {
  const dx = item.x - x;
  const dy = item.y - y;
  return dx * dx + dy * dy <= reachSquared;
}

/** A pre-created, all-released pool of `size` `Pickup` images. */
function createPool(
  scene: Phaser.Scene,
  size: number,
  textureKey: string,
): Phaser.GameObjects.Group {
  const group = scene.add.group({ classType: Pickup, maxSize: size });
  // Two loops on purpose: a get-then-release loop would hand back the same member every time.
  for (let i = 0; i < size; i++) group.create(0, 0, textureKey, undefined, false, false);
  releaseGroup(group);
  return group;
}

function releaseGroup(group: Phaser.GameObjects.Group): void {
  const members = group.getChildren() as Pickup[];
  for (let i = 0; i < members.length; i++) members[i]!.release();
}
