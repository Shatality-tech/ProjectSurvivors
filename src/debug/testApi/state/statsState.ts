import type Phaser from 'phaser';
import { EVOLUTIONS } from '../../../data/evolutions';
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
    effects: {
      ...(run?.stats.effects ?? NO_STAT_EFFECTS),
      steps: { ...(run?.stats.effects ?? NO_STAT_EFFECTS).steps },
      enchantBladeAdd: enchantBladeAdd(run),
    },
  };
}

/** Enchant Blade's flat damage add right now (4 + 0.4 per INT point), or 0 while it is not owned. */
function enchantBladeAdd(run: GameScene | null): number {
  if (run === null || !run.evolutions.ownsEvolution('enchantBlade')) return 0;
  const evolution = EVOLUTIONS.enchantBlade;
  const baseAdd = evolution.skillModifiers[0].add;
  return baseAdd + evolution.intDamageAddPerPoint * run.stats.effects.intPoints;
}

/** `state().combat`: crit count and latest crit, the latest scaled push and status. Null before a run. */
export function buildCombatState(run: GameScene | null): TestState['combat'] {
  if (run === null) return null;
  const { crits, lastCrit, lastPush, lastStatus } = run.combat;
  return {
    crits,
    lastCrit: lastCrit === null ? null : { ...lastCrit },
    lastPush: lastPush === null ? null : { ...lastPush },
    lastStatus: lastStatus === null ? null : { ...lastStatus },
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
