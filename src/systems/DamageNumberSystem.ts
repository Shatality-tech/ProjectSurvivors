import type Phaser from 'phaser';
import { FEEL } from '../data/feel';
import { registerPool } from '../shared/poolRegistry';
import { DamageNumber } from '../entities/DamageNumber';
import { damageNumberAlpha, damageNumberOffset, formatDamage } from '../logic/feel';
import { findOldestActive } from '../logic/pooling';

/** Values below this use the lazily filled string cache; larger ones are formatted on demand. */
const TEXT_CACHE_SIZE = 10000;

/** Owns the pool of floating damage numbers: show on a hit, rise and fade on the run clock. */
export class DamageNumberSystem {
  /** Text of the most recently shown number; '' at run start. */
  lastText = '';
  private readonly numbers: DamageNumber[] = [];
  private nextSpawnOrder = 0;
  private newestNumber: DamageNumber | null = null;
  private readonly textCache: (string | undefined)[] = [];

  constructor(scene: Phaser.Scene) {
    for (let i = 0; i < FEEL.damageNumberPoolSize; i++) {
      const number = new DamageNumber(scene);
      scene.add.existing(number);
      number.release();
      this.numbers.push(number);
    }
    registerPool({
      name: 'damageNumbers',
      active: () => this.activeCount(),
      total: () => this.totalCount(),
    });
  }

  /**
   * Shows a number for `amount` at (x, y): the first free slot, or the oldest when all are busy.
   * Boss hits are yellow. `nowMs` is run-clock time.
   */
  show(x: number, y: number, amount: number, isBoss: boolean, nowMs: number): void {
    let slot: DamageNumber | null = null;
    for (let i = 0; i < this.numbers.length; i++) {
      const candidate = this.numbers[i]!;
      if (!candidate.active) {
        slot = candidate;
        break;
      }
    }
    if (slot === null) {
      const oldestIndex = findOldestActive(this.numbers);
      if (oldestIndex === -1) return;
      slot = this.numbers[oldestIndex]!;
    }
    const text = this.textFor(amount);
    const tint = isBoss ? FEEL.damageNumberBossColor : FEEL.damageNumberColor;
    slot.show(x, y, text, tint, nowMs, this.nextSpawnOrder++);
    this.newestNumber = slot;
    this.lastText = text;
  }

  /** Moves, fades and releases the active numbers for run-clock time `nowMs`. No allocation. */
  update(nowMs: number): void {
    for (let i = 0; i < this.numbers.length; i++) {
      const number = this.numbers[i]!;
      if (!number.active) continue;
      const ageMs = nowMs - number.startMs;
      if (ageMs >= FEEL.damageNumberLifetimeMs) {
        number.release();
        continue;
      }
      number.y =
        number.startY +
        damageNumberOffset(ageMs, FEEL.damageNumberLifetimeMs, FEEL.damageNumberRisePx);
      number.setAlpha(
        damageNumberAlpha(ageMs, FEEL.damageNumberFadeStartMs, FEEL.damageNumberLifetimeMs),
      );
    }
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

  /** The most recently shown number's y, alpha and fontScale (fontSize / fontData.size; 1 = crisp) while it is still active, else null. */
  newest(): { y: number; alpha: number; fontScale: number } | null {
    const number = this.newestNumber;
    if (number === null || !number.active) return null;
    return { y: number.y, alpha: number.alpha, fontScale: number.fontSize / number.fontData.size };
  }

  /** Drops the references; the display list destroys the objects with the scene. */
  destroy(): void {
    this.numbers.length = 0;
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
