import type Phaser from 'phaser';
import type { GameScene } from '../../../run/GameScene';
import { NO_STAT_EFFECTS, STAT_IDS, type StatId } from '../../../progression/rules/stats';
import { SCENE_KEYS } from '../../../shared/sceneKeys';
import type { LevelUpScene } from '../../../ui/LevelUpScene';
import type { StatRowState } from '../../../ui/StatRow';
import type { PauseScene } from '../../../ui/PauseScene';
import type { TestState } from '../types';

/** `state().stats`: the class's stat values, points, next costs and effects. Allocates: tests only. */
export function buildStatsState(run: GameScene | null): TestState['stats'] {
  const nextCost = {} as Record<StatId, number | null>;
  for (const id of STAT_IDS) nextCost[id] = run === null ? null : run.stats.nextCost(id);
  return {
    enabled: run?.stats.enabled ?? false,
    values: run?.stats.values ? { ...run.stats.values } : null,
    points: run?.stats.points ?? 0,
    nextCost,
    effects: { ...(run?.stats.effects ?? NO_STAT_EFFECTS) },
  };
}

/** The stat row of the open level-up overlay; null if its scene is not running or has no row. */
export function levelUpStatsState(game: Phaser.Game): StatRowState | null {
  if (!game.scene.isActive(SCENE_KEYS.levelUp)) return null;
  return (game.scene.getScene(SCENE_KEYS.levelUp) as LevelUpScene).statRowState();
}

/** `state().pause`: the stat lines of the open pause overlay; null while it is not open. */
export function buildPauseState(game: Phaser.Game, paused: boolean): TestState['pause'] {
  if (!paused || !game.scene.isActive(SCENE_KEYS.pause)) return null;
  return { stats: (game.scene.getScene(SCENE_KEYS.pause) as PauseScene).statLines() };
}
