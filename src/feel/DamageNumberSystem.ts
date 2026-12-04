import type Phaser from 'phaser';
import { CRIT } from '../data/stats';
import { TEXTURE_KEYS } from '../shared/textureKeys';
import { FEEL } from '../data/feel';
import { registerPool } from '../shared/poolRegistry';
import { DamageNumber } from './DamageNumber';
import { ELEMENT_PALETTE } from '../data/elements';
import type { Element } from '../skills/rules/skillTypes';
import { damageNumberAlpha, damageNumberDrift, damageNumberHop, formatDamage } from './rules/feel';
import { findOldestActive } from '../shared/pooling';

/** What `newest()` reports (for `state().feel`). */
export interface NewestDamageNumber {
  x: number;
  y: number;
  startX: number;
  startY: number;
  ageMs: number;
  alpha: number;
  fontScale: number;
  tint: number;
}

/** Values below this use the lazily filled string cache; larger ones are formatted on demand. */
const TEXT_CACHE_SIZE = 10000;

/** Owns the pool of floating damage numbers: show on a hit, hop, drift and fade on the run clock. */
export class DamageNumberSystem {
  /** Text of the most recently shown number; '' at run start. */
  lastText = '';
  private readonly numbers: DamageNumber[] = [];
  /** One starburst per number slot (same index), shown behind a crit number only. */
  private readonly bursts: Phaser.GameObjects.Image[] = [];
  private nextSpawnOrder = 0;
  /** Run-clock time of the last `update`; the age `newest()` reports is measured to it. */
  private lastUpdateMs = 0;
  private newestNumber: DamageNumber | null = null;
  /** The last `show` call (run-clock ms and position) and how many numbers already stack there, for multi-hit staggering. */
  private lastShowMs = -1;
  private lastShowX = 0;
  private lastShowY = 0;
  private stackCount = 0;
  private readonly textCache: (string | undefined)[] = [];

  constructor(scene: Phaser.Scene) {
    for (let i = 0; i < FEEL.damageNumberPoolSize; i++) {
      const number = new DamageNumber(scene);
      scene.add.existing(number);
      number.release();
      this.numbers.push(number);
      // Depth just below the numbers (5), above enemies and gems.
      const burst = scene.add
        .image(0, 0, TEXTURE_KEYS.damageCritBurst)
        .setDepth(4.9)
        .setTint(CRIT.burstColor)
        .setVisible(false);
      this.bursts.push(burst);
    }
    registerPool({
      name: 'damageNumbers',
      active: () => this.activeCount(),
      total: () => this.totalCount(),
    });
  }

  /**
   * Shows a number for `amount` at (x, y): the first free slot, or the oldest when all are busy.
   * `tint` colours the digits (see `tintFor`). `nowMs` is run-clock time. A number shown at the
   * same position in the same frame as the previous one (several hits on one enemy, Hundred Spears) starts
   * `damageNumberStackOffsetPx` higher than that one, so the numbers do not pile up. A `crit` is
   * drawn in the larger font with a starburst behind it.
   */
  show(x: number, y: number, amount: number, tint: number, nowMs: number, crit: boolean): void {
    const sameSpot = nowMs === this.lastShowMs && x === this.lastShowX && y === this.lastShowY;
    this.stackCount = sameSpot ? this.stackCount + 1 : 0;
    this.lastShowMs = nowMs;
    this.lastShowX = x;
    this.lastShowY = y;
    let slotIndex = -1;
    for (let i = 0; i < this.numbers.length; i++) {
      if (!this.numbers[i]!.active) {
        slotIndex = i;
        break;
      }
    }
    if (slotIndex === -1) slotIndex = findOldestActive(this.numbers);
    if (slotIndex === -1) return;
    const slot = this.numbers[slotIndex]!;
    const text = this.textFor(amount);
    slot.show(
      x,
      y - this.stackCount * FEEL.damageNumberStackOffsetPx,
      text,
      tint,
      nowMs,
      this.nextSpawnOrder++,
      crit,
    );
    // A reused slot always hides the previous burst; only a crit shows its own.
    const burst = this.bursts[slotIndex]!;
    burst.setVisible(crit);
    if (crit) burst.setPosition(slot.x, slot.y).setAlpha(1).setScale(CRIT.burstStartScale);
    this.newestNumber = slot;
    this.lastText = text;
  }

  /**
   * Digit colour for a hit: the element's colour for a damage-over-time tick, else yellow on the
   * boss, else white.
   */
  tintFor(isBoss: boolean, element: Element | null): number {
    if (element !== null) return ELEMENT_PALETTE[element].main;
    return isBoss ? FEEL.damageNumberBossColor : FEEL.damageNumberColor;
  }

  /** Moves, fades and releases the active numbers for run-clock time `nowMs`. No allocation. */
  update(nowMs: number): void {
    this.lastUpdateMs = nowMs;
    for (let i = 0; i < this.numbers.length; i++) {
      const number = this.numbers[i]!;
      if (!number.active) continue;
      const ageMs = nowMs - number.startMs;
      if (ageMs >= FEEL.damageNumberLifetimeMs) {
        number.release();
        this.bursts[i]!.setVisible(false);
        continue;
      }
      number.x =
        number.startX +
        damageNumberDrift(
          ageMs,
          FEEL.damageNumberLifetimeMs,
          FEEL.damageNumberDriftPx,
          number.spawnOrder,
        );
      number.y =
        number.startY + damageNumberHop(ageMs, FEEL.damageNumberLifetimeMs, FEEL.damageNumberHopPx);
      const alpha = damageNumberAlpha(
        ageMs,
        FEEL.damageNumberFadeStartMs,
        FEEL.damageNumberLifetimeMs,
      );
      number.setAlpha(alpha);
      if (number.isCrit) this.moveBurst(this.bursts[i]!, number, ageMs, alpha);
    }
  }

  /** The burst follows its number (drift, hop, alpha) and pops in from a smaller size. */
  private moveBurst(
    burst: Phaser.GameObjects.Image,
    number: DamageNumber,
    ageMs: number,
    alpha: number,
  ): void {
    const popProgress = Math.min(1, ageMs / CRIT.burstPopMs);
    const scale = CRIT.burstStartScale + (1 - CRIT.burstStartScale) * popProgress;
    burst.setPosition(number.x, number.y).setAlpha(alpha).setScale(scale);
  }

  /** Number of numbers currently shown. */
  activeCount(): number {
    let count = 0;
    for (let i = 0; i < this.numbers.length; i++) if (this.numbers[i]!.active) count++;
    return count;
  }

  /** Pool size. */
  totalCount(): number {
    return this.numbers.length;
  }

  /**
   * The most recently shown number while it is still active, else null: position, start position,
   * age at the last `update`, alpha, fontScale (fontSize / fontData.size; 1 = crisp) and tint.
   */
  newest(): NewestDamageNumber | null {
    const number = this.newestNumber;
    if (number === null || !number.active) return null;
    return {
      x: number.x,
      y: number.y,
      startX: number.startX,
      startY: number.startY,
      ageMs: this.lastUpdateMs - number.startMs,
      alpha: number.alpha,
      fontScale: number.fontSize / number.fontData.size,
      tint: number.tintTopLeft,
    };
  }

  /** Start y of every shown number, oldest first. Allocates: tests only. */
  startYs(): number[] {
    const shown = this.numbers.filter((number) => number.active);
    shown.sort((a, b) => a.spawnOrder - b.spawnOrder);
    return shown.map((number) => number.startY);
  }

  /** Drops the references; the display list destroys the objects with the scene. */
  destroy(): void {
    this.numbers.length = 0;
    this.bursts.length = 0;
    this.newestNumber = null;
  }

  /** Text for a damage value; cached per rounded value so a hit does not build a new string. */
  private textFor(amount: number): string {
    const rounded = Math.max(1, Math.round(amount));
    if (rounded >= TEXT_CACHE_SIZE) return formatDamage(amount);
    let text = this.textCache[rounded];
    if (text === undefined) {
      text = formatDamage(amount);
      this.textCache[rounded] = text;
    }
    return text;
  }
}
