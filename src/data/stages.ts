import type { EnemyRole, WaveRow } from '../enemies/rules/waveSchedule';
import type { GroundId } from './art';
import type { MusicTrack } from './audio';
import type { CardId } from './cards';
import type { EnemyId } from './enemies';
import type { WaveEventDef } from '../enemies/rules/waveEvents';
import { WAVE_EVENTS } from './waveEvents';
import { BOSS_SPAWN_MS, ENRAGE_AT_MS, WAVES } from './waves';

/** Identifier of a stage. */
export type StageId = 'pronteraCulvert' | 'placeholderField';

/** One stage of a run: its look, sound, roster, wave table and boss timing (times are stage ms). */
export interface StageDef {
  readonly id: StageId;
  /** Shown in the HUD and on the name banner. */
  readonly name: string;
  readonly ground: GroundId;
  readonly music: MusicTrack;
  /** Which enemy fills each role of the wave mix. */
  readonly roster: Readonly<Record<EnemyRole, EnemyId>>;
  readonly waves: readonly WaveRow[];
  /** The stage boss: must be a role-`boss` enemy (it takes the reserved boss pool slot). */
  readonly bossId: EnemyId;
  readonly bossAtMs: number;
  readonly enrageAtMs: number;
  /** Integer multiplier on a regular enemy's gem XP in this stage (the boss drops no gem). */
  readonly gemXpScale: number;
  /** Scripted wave events, sorted by `atMs`, all before `bossAtMs`. */
  readonly events: readonly WaveEventDef[];
  /** The card this stage's boss always offers in the MVP chest, or null (the last stage: its kill wins, no chest). */
  readonly mvpCard: CardId | null;
}

/**
 * The stages in order; the last one's boss wins the run. Stage 2 is a placeholder (the MVP
 * enemies on the green field) until phase 17 replaces it with Payon Forest.
 */
export const STAGES: readonly StageDef[] = [
  {
    id: 'pronteraCulvert',
    name: 'Prontera Culvert',
    ground: 'culvert',
    music: 'battle',
    roster: { walker: 'tarou', swarmer: 'thiefBug', brute: 'thiefBugMale' },
    waves: WAVES,
    bossId: 'goldenThiefBug',
    bossAtMs: BOSS_SPAWN_MS,
    enrageAtMs: ENRAGE_AT_MS,
    gemXpScale: 1,
    events: WAVE_EVENTS,
    mvpCard: 'goldenThiefBugCard',
  },
  {
    id: 'placeholderField',
    name: 'Stage 2',
    ground: 'field',
    music: 'battle',
    roster: { walker: 'walker', swarmer: 'swarmer', brute: 'brute' },
    waves: WAVES,
    bossId: 'boss',
    bossAtMs: BOSS_SPAWN_MS,
    enrageAtMs: ENRAGE_AT_MS,
    gemXpScale: 3,
    events: WAVE_EVENTS,
    mvpCard: null,
  },
];

/** Stage transition and enrage tuning. */
export const STAGE_TIMING = {
  /** How long the "Stage clear" banner (and the empty field) lasts. */
  clearBannerMs: 2000,
  /** How long the new stage's name shows; spawning already runs. */
  nameBannerMs: 1500,
  /** Boss speed and contact damage multiplier once the stage is enraged. */
  enrageBossFactor: 1.3,
  /** Regular spawns-per-second multiplier once the stage is enraged. */
  enrageSpawnFactor: 1.5,
} as const;
