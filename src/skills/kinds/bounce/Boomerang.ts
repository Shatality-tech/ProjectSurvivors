import type Phaser from 'phaser';
import { BOUNCE_LOOK } from '../../../data/skillLooks';
import { LINE_ART } from '../../../data/art';
import type { SkillId } from '../../../data/skills';
import type { BoomerangFlight } from '../../rules/bounce';

/** Everything `Boomerang.launch` needs; one object owned by the thrower, refilled per spear. */
export interface BoomerangLaunch {
  x: number;
  y: number;
  /** Unit flight direction. */
  dirX: number;
  dirY: number;
  tint: number;
  damage: number;
  /** The skill credited with this spear's damage in the tally. */
  sourceId: SkillId;
  hitRadius: number;
  /** px flown out before the spear turns. */
  range: number;
  speedPxPerSecond: number;
}

/**
 * One pooled spear of the bounce kind: a plain image (no physics body, hits are checked by
 * distance), its flight state and a hit mark per enemy pool slot. A mark stores the enemy's
 * `lifeId + 1` (the +1 keeps life 0 from matching an empty slot), so "already hit in this
 * direction" is one array read and a recycled enemy is a new life.
 */
export class Boomerang {
  /** The flight state `advanceBoomerang` moves. */
  readonly flight: BoomerangFlight = {
    x: 0,
    y: 0,
    dirX: 1,
    dirY: 0,
    travelled: 0,
    returning: false,
  };
  /** True while the spear is in the air. */
  active = false;
  /** Damage per hit, hit radius, outbound range and speed, all fixed at the throw. */
  damage = 0;
  /** The skill credited with the spear's damage in the tally, fixed at the throw. */
  sourceId: SkillId = 'spearBoomerang';
  hitRadius = 0;
  range = 0;
  speedPxPerSecond = 0;
  /** Run-clock ms the spear has been flying (counted per ticked frame). */
  flightMs = 0;
  private readonly hitMarks: Uint32Array;

  constructor(
    readonly image: Phaser.GameObjects.Image,
    enemyPoolSize: number,
  ) {
    this.hitMarks = new Uint32Array(enemyPoolSize);
    image
      .setScale(BOUNCE_LOOK.lengthPx / LINE_ART.thrustWidth, LINE_ART.thrustThicknessScale)
      .setVisible(false);
  }

  /** Puts the spear in the air as `spec` says. */
  launch(spec: BoomerangLaunch): void {
    const flight = this.flight;
    flight.x = spec.x;
    flight.y = spec.y;
    flight.dirX = spec.dirX;
    flight.dirY = spec.dirY;
    flight.travelled = 0;
    flight.returning = false;
    this.damage = spec.damage;
    this.sourceId = spec.sourceId;
    this.hitRadius = spec.hitRadius;
    this.range = spec.range;
    this.speedPxPerSecond = spec.speedPxPerSecond;
    this.flightMs = 0;
    this.hitMarks.fill(0);
    this.active = true;
    this.image
      .setTint(spec.tint)
      .setRotation(Math.atan2(spec.dirY, spec.dirX))
      .setPosition(spec.x, spec.y)
      .setVisible(true);
  }

  /** True if the enemy in pool slot `enemyIndex` with `lifeId` was already hit in this direction. */
  hasHit(enemyIndex: number, lifeId: number): boolean {
    return this.hitMarks[enemyIndex] === lifeId + 1;
  }

  /** Remembers that the enemy in pool slot `enemyIndex` with `lifeId` was hit in this direction. */
  markHit(enemyIndex: number, lifeId: number): void {
    this.hitMarks[enemyIndex] = lifeId + 1;
  }

  /** Forgets every hit, so the return leg can hit each enemy once more. */
  clearHits(): void {
    this.hitMarks.fill(0);
  }

  /** Takes the spear out of the air and hides it. */
  release(): void {
    this.active = false;
    this.image.setVisible(false);
  }
}
