import { MAX_LINE_SKILLS, MAX_LINE_TARGETS, MAX_LINE_THRUSTS } from '../../../data/skills';
import { thrustsDue } from '../../rules/line';

/**
 * The pending thrust sequence of each line slot: when it was cast, how many thrusts of how many
 * have landed, and the line directions fixed at the cast. Preallocated typed arrays, so nothing is
 * allocated per frame. A slot is a line skill's position among the owned line skills.
 */
export class LineSequences {
  private readonly active = new Uint8Array(MAX_LINE_SKILLS);
  private readonly castMs = new Float64Array(MAX_LINE_SKILLS);
  private readonly done = new Uint8Array(MAX_LINE_SKILLS);
  private readonly total = new Uint8Array(MAX_LINE_SKILLS);
  private readonly lines = new Uint8Array(MAX_LINE_SKILLS);
  /** Line directions, indexed by line slot (`slot * MAX_LINE_TARGETS + line`). */
  private readonly dirX = new Float64Array(MAX_LINE_SKILLS * MAX_LINE_TARGETS);
  private readonly dirY = new Float64Array(MAX_LINE_SKILLS * MAX_LINE_TARGETS);

  /** Ends every pending sequence. */
  dropAll(): void {
    this.active.fill(0);
  }

  /** True while the slot has thrusts left to land. */
  isActive(slot: number): boolean {
    return this.active[slot] === 1;
  }

  /** Starts a sequence of `thrustTotal` thrusts on `lineCount` lines cast at `nowMs` (none landed yet). */
  start(slot: number, nowMs: number, thrustTotal: number, lineCount: number): void {
    this.active[slot] = 1;
    this.castMs[slot] = nowMs;
    this.done[slot] = 0;
    this.total[slot] = Math.min(thrustTotal, MAX_LINE_THRUSTS);
    this.lines[slot] = lineCount;
  }

  /** Stores the unit direction of line `line` of the slot's sequence. */
  setDirection(slot: number, line: number, x: number, y: number): void {
    this.dirX[slot * MAX_LINE_TARGETS + line] = x;
    this.dirY[slot * MAX_LINE_TARGETS + line] = y;
  }

  /** Unit direction x of a line slot (`slot * MAX_LINE_TARGETS + line`). */
  directionX(lineSlot: number): number {
    return this.dirX[lineSlot]!;
  }

  /** Unit direction y of a line slot. */
  directionY(lineSlot: number): number {
    return this.dirY[lineSlot]!;
  }

  /** Lines of the slot's current cast. */
  lineCount(slot: number): number {
    return this.lines[slot]!;
  }

  /** Thrusts of the slot's current cast that have landed (the 0-based index of the next one). */
  thrustsDone(slot: number): number {
    return this.done[slot]!;
  }

  /** How many more thrusts of the slot are due at `nowMs`. */
  dueAt(slot: number, gapMs: number, nowMs: number): number {
    return thrustsDue(this.castMs[slot]!, gapMs, this.total[slot]!, this.done[slot]!, nowMs);
  }

  /** Counts one landed thrust; ends the sequence after the last. */
  markLanded(slot: number): void {
    this.done[slot] = this.done[slot]! + 1;
    if (this.done[slot] >= this.total[slot]!) this.active[slot] = 0;
  }
}
