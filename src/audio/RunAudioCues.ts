import type { EnemySystem } from '../enemies/EnemySystem';
import type { SkillSystem } from '../skills/SkillSystem';
import { getAudio } from './AudioDirector';

/**
 * Plays the sounds of events that happen inside systems: a new shot, a new nova, and the boss
 * spawning (which also switches to the boss music). Compares counters once per frame, so each kind
 * of event plays at most once per frame however many happened. Reads state only, never changes it.
 */
export class RunAudioCues {
  private lastShotCount = 0;
  private lastNovaCount = 0;
  private lastBossSpawns = 0;

  constructor(
    private readonly skills: SkillSystem,
    private readonly enemies: EnemySystem,
  ) {}

  /** Call once per run frame; `nowMs` is run-clock time. */
  update(nowMs: number): void {
    const shots = this.skills.projectiles.shotCount;
    // Damaging novas only: Provoke is silent.
    const novas = this.skills.nova.damagingFiredCount;
    const bossSpawns = this.enemies.bossSpawns;
    const newShot = shots > this.lastShotCount;
    const newNova = novas > this.lastNovaCount;
    const newBoss = bossSpawns > this.lastBossSpawns;
    this.lastShotCount = shots;
    this.lastNovaCount = novas;
    this.lastBossSpawns = bossSpawns;
    const audio = getAudio();
    if (newShot) audio.playSfx('shoot', nowMs);
    if (newNova) audio.playSfx('pulse', nowMs);
    if (newBoss) {
      audio.playSfx('bossSpawn', nowMs);
      audio.playMusic('boss');
    }
  }
}
