import { ENEMY_ART } from '../../../data/art';
import { STATUS_LOOKS } from '../../../data/statusLooks';
import type { Enemy } from '../../../enemies/Enemy';
import type { HeadIcon } from '../../../feel/rules/statusLooks';
import type { StatusLookSystem } from '../../../feel/StatusLookSystem';
import type { GameScene } from '../../../run/GameScene';
import {
  ICE_BLOCK_TEXTURE_KEYS,
  SNARE_TEXTURE_KEYS,
  STATUS_ICON_KEYS,
  STUN_STAR_TEXTURE_KEYS,
} from '../../../shared/textureKeys';
import type { TestState } from '../types';

type LooksState = TestState['statuses']['looks'];
type LookEntry = LooksState['list'][number];
type OverlayCounts = LooksState['overlays'];

/** A sprite's tint as tests see it: 'flash' (white fill), null (untinted) or the tint colour. */
type TintReading = LooksState['tints'][number];

/** `tintTopLeft` of a sprite with no tint (Phaser's default). */
const UNTINTED = 0xffffff;

/** `state().statuses.looks` before any run exists. */
export function emptyLooksState(): LooksState {
  return { tints: [], bossTint: null, overlays: zeroOverlays(), list: [], boss: null, elite: null };
}

/**
 * `state().statuses.looks`: what the look images and enemy sprites actually show, read off the
 * game objects (never from bookkeeping). `list` and `tints` follow `enemyList` order (regular slots only; the boss and the elite have their own entries). Allocates:
 * tests only.
 */
export function buildLooksState(run: GameScene): LooksState {
  const looks = run.statusLooks;
  const overlays = zeroOverlays();
  const tints: TintReading[] = [];
  const list: LookEntry[] = [];
  const members = run.enemies.members();
  for (let slot = 0; slot < members.length; slot++) {
    countOverlays(looks, slot, overlays);
    const enemy = members[slot]!;
    if (!enemy.active || slot >= run.enemies.totalCount()) continue;
    tints.push(readTint(enemy));
    list.push(lookEntry(looks, slot, enemy));
  }
  const bossIndex = run.enemies.bossIndex;
  const bossAlive = run.enemies.bossAlive();
  const eliteAlive = run.enemies.eliteAlive();
  return {
    tints,
    bossTint: bossAlive ? readTint(run.enemies.boss) : null,
    overlays,
    list,
    boss: bossAlive ? lookEntry(looks, bossIndex, run.enemies.boss) : null,
    elite: eliteAlive
      ? {
          ...lookEntry(looks, run.enemies.eliteIndex, run.enemies.elite),
          tint: readTint(run.enemies.elite),
        }
      : null,
  };
}

/** Visible overlay counts for every slot (boss included): the bench reads these too. */
export function countVisibleOverlays(looks: StatusLookSystem): OverlayCounts {
  const overlays = zeroOverlays();
  for (let slot = 0; slot < looks.heads.length; slot++) countOverlays(looks, slot, overlays);
  return overlays;
}

function zeroOverlays(): OverlayCounts {
  return { iceBlock: 0, stunStars: 0, sleepZ: 0, provokeMark: 0, snare: 0 };
}

function countOverlays(looks: StatusLookSystem, slot: number, overlays: OverlayCounts): void {
  const head = headIconOf(looks, slot);
  if (head !== null) overlays[head]++;
  if (looks.bodies[slot]!.visible) overlays.iceBlock++;
  if (looks.feet[slot]!.visible) overlays.snare++;
}

function readTint(enemy: Enemy): TintReading {
  if (enemy.tintFill) return 'flash';
  return enemy.tintTopLeft === UNTINTED ? null : enemy.tintTopLeft;
}

/** Which head icon is shown, from the head image's texture key. */
function headIconOf(looks: StatusLookSystem, slot: number): HeadIcon | null {
  const head = looks.heads[slot]!;
  if (!head.visible) return null;
  const key = head.texture.key;
  if (key === STATUS_ICON_KEYS.sleep) return 'sleepZ';
  if (key === STATUS_ICON_KEYS.provoke) return 'provokeMark';
  return 'stunStars';
}

function lookEntry(looks: StatusLookSystem, slot: number, enemy: Enemy): LookEntry {
  const head = looks.heads[slot]!;
  const body = looks.bodies[slot]!;
  const feet = looks.feet[slot]!;
  const icon = headIconOf(looks, slot);
  const halfSize = ENEMY_ART[enemy.def.id].size / 2;
  const unbobbedHeadY = enemy.y - halfSize - STATUS_LOOKS.headGapPx;
  return {
    head: icon,
    body:
      body.visible && body.texture.key === ICE_BLOCK_TEXTURE_KEYS[enemy.def.id] ? 'iceBlock' : null,
    feet: feet.visible && feet.texture.key === SNARE_TEXTURE_KEYS[enemy.def.id] ? 'snare' : null,
    headX: head.x,
    headY: head.y,
    bodyX: body.x,
    bodyY: body.y,
    bodyWidth: body.visible ? body.displayWidth : 0,
    starFrame: icon === 'stunStars' ? STUN_STAR_TEXTURE_KEYS.indexOf(head.texture.key) : -1,
    zOffsetY: icon === 'sleepZ' ? head.y - unbobbedHeadY : 0,
  };
}
