import type { EnemySystem } from '../enemies/EnemySystem';
import type { WeaponSystem } from '../weapons/WeaponSystem';
import { getAudio } from './AudioDirector';

/**
 * Plays the sounds of events that happen inside systems: a new shot, a new Pulse, and the boss
 * spawning (which also switches to the boss music). Compares counters once per frame, so each kind
 * of event plays at most once per frame however many happened. Reads state only, never changes it.
 */
export class RunAudioCues {
  private lastShotCount = 0;
  private lastPulseCount = 0;
  private lastBossSpawns = 0;

  constructor(
    private readonly weapons: WeaponSystem,
    private readonly enemies: EnemySystem,
  ) {}

  /** Call once per run frame; `nowMs` is run-clock time. */
  update(nowMs: number): void {
    const shots = this.weapons.bolts.shotCount;
    const pulses = this.weapons.pulse.firedCount;
    const bossSpawns = this.enemies.bossSpawns;
    const newShot = shots > this.lastShotCount;
    const newPulse = pulses > this.lastPulseCount;
    const newBoss = bossSpawns > this.lastBossSpawns;
    // Counters are saved even without audio, so audio that appears later never replays old events.
    this.lastShotCount = shots;
    this.lastPulseCount = pulses;
    this.lastBossSpawns = bossSpawns;
    const audio = getAudio();
    if (audio === null) return;
    if (newShot) audio.playSfx('shoot', nowMs);
    if (newPulse) audio.playSfx('pulse', nowMs);
    if (newBoss) {
      audio.playSfx('bossSpawn', nowMs);
      audio.playMusic('boss');
    }
  }
}
