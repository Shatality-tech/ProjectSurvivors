const QUARTER_TURN = Math.PI / 2;

/** Angles closer than this to their target snap onto it (floating-point steps rarely land exactly). */
const SNAP_RADIANS = 1e-9;

/** Rate (rad/ms) used for a zero-length fade: finite, so `rate * 0` stays 0 for an empty step. */
const INSTANT_RATE = 1e9;

/**
 * Pure model of the music crossfades: one gain per track, no Phaser. Each gain is `sin(angle)` with
 * the angle moving between 0 and pi/2, so a clean crossfade is exactly equal-power (the fading-in
 * track follows sin, the fading-out one cos). Every request keeps the angles where they are and
 * only changes their targets and speed, so no gain ever jumps and a track that is fading out never
 * rises unless it is requested again.
 *
 * The owner (AudioDirector) reads `takeStarted` / `takeStopped` after each change to know when to
 * start a sound from the beginning or stop it. Fixed arrays, so `advance` allocates nothing.
 */
export class MusicMixer<T extends string> {
  private readonly angles: Float64Array;
  private readonly targets: Float64Array;
  private readonly started: boolean[];
  private readonly stopped: boolean[];
  /** Angle change per ms of the fade that is currently running (shared by all tracks). */
  private rate = 0;
  private currentIndex = -1;

  constructor(private readonly tracks: readonly T[]) {
    this.angles = new Float64Array(tracks.length);
    this.targets = new Float64Array(tracks.length);
    this.started = new Array<boolean>(tracks.length).fill(false);
    this.stopped = new Array<boolean>(tracks.length).fill(false);
  }

  /** The track being faded to, or null for silence. */
  get current(): T | null {
    return this.currentIndex === -1 ? null : this.tracks[this.currentIndex]!;
  }

  /** True while any gain has not reached its target. */
  get fading(): boolean {
    for (let i = 0; i < this.angles.length; i++) {
      if (this.angles[i] !== this.targets[i]) return true;
    }
    return false;
  }

  /** Gain 0..1 of `track`. */
  gain(track: T): number {
    return Math.sin(this.angles[this.indexOf(track)]!);
  }

  /**
   * Fades `track` in and every other track out over `fadeMs`, starting from the current gains.
   * Does nothing if `track` is already current. A track at gain 0 is flagged started (play it from
   * its beginning); one that is still audible just rises again.
   */
  play(track: T, fadeMs: number): void {
    const index = this.indexOf(track);
    if (index === this.currentIndex) return;
    this.rate = this.rateFor(fadeMs);
    this.currentIndex = index;
    for (let i = 0; i < this.angles.length; i++) {
      this.setTarget(i, i === index ? QUARTER_TURN : 0);
    }
  }

  /** Fades every track out over `fadeMs` from the current gains; `current` becomes null. */
  stopAll(fadeMs: number): void {
    this.rate = this.rateFor(fadeMs);
    this.currentIndex = -1;
    for (let i = 0; i < this.angles.length; i++) this.setTarget(i, 0);
  }

  /** Moves every gain toward its target by `deltaMs`; a track that reaches 0 is flagged stopped. */
  advance(deltaMs: number): void {
    const step = this.rate * deltaMs;
    for (let i = 0; i < this.angles.length; i++) {
      const angle = this.angles[i]!;
      const target = this.targets[i]!;
      if (angle === target) continue;
      const reached = Math.abs(target - angle) <= step + SNAP_RADIANS;
      const next = reached ? target : angle < target ? angle + step : angle - step;
      this.angles[i] = next;
      if (target === 0 && next === 0) this.stopped[i] = true;
    }
  }

  /** True once after `track` was newly requested from silence (start it from the beginning). */
  takeStarted(track: T): boolean {
    const index = this.indexOf(track);
    const flag = this.started[index]!;
    this.started[index] = false;
    return flag;
  }

  /** True once after `track` faded all the way to 0 (stop it). */
  takeStopped(track: T): boolean {
    const index = this.indexOf(track);
    const flag = this.stopped[index]!;
    this.stopped[index] = false;
    return flag;
  }

  private setTarget(index: number, target: number): void {
    const wasRising = this.targets[index]! > 0;
    this.targets[index] = target;
    const silent = this.angles[index] === 0;
    if (target > 0 && silent) {
      // A track still marked "stopped" but not yet stopped by the owner is restarted by the owner.
      this.started[index] = true;
      this.stopped[index] = false;
    } else if (target === 0 && silent && wasRising) {
      // Requested and cancelled before its gain moved: it was started at volume 0, so stop it.
      this.started[index] = false;
      this.stopped[index] = true;
    }
  }

  private rateFor(fadeMs: number): number {
    return fadeMs <= 0 ? INSTANT_RATE : QUARTER_TURN / fadeMs;
  }

  private indexOf(track: T): number {
    const index = this.tracks.indexOf(track);
    if (index === -1) throw new RangeError(`Unknown music track: ${track}`);
    return index;
  }
}
