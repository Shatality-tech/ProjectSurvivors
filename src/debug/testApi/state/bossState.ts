import { ENEMIES } from '../../../data/enemies';
import { bossSpeedFactor, isArmoured, runningSkill } from '../../../enemies/rules/bossMachine';
import type { GameScene } from '../../../run/GameScene';
import type { TestState } from '../types';

/** The skill-machine fields of `state().boss`; plain-chaser values while no skilled boss is alive. */
export function buildBossSkillFields(
  run: GameScene,
): Omit<
  NonNullable<TestState['boss']>,
  'alive' | 'hp' | 'x' | 'y' | 'spawns' | 'recycled' | 'enrageFactor'
> {
  const boss = run.enemies.boss;
  const brain = boss.brain!;
  const breakBar = boss.breakBar!;
  const alive = run.enemies.bossAlive();
  const readyAtMs: Record<string, number> = {};
  if (brain.def !== null) {
    for (let index = 0; index < brain.def.skills.length; index++) {
      readyAtMs[brain.def.skills[index]!.id] = brain.readyAtMs[index]!;
    }
  }
  return {
    type: alive ? boss.def.id : null,
    state: brain.state,
    // Only a skill in telegraph or act counts as running: a cancelled one is over at once.
    skill: isArmoured(brain) ? (runningSkill(brain)?.id ?? null) : null,
    shell: alive && run.clock.elapsedMs < brain.shellEndMs,
    phase: brain.phase,
    speed: alive ? ENEMIES[boss.def.id].speed * bossSpeedFactor(brain) : 0,
    startedAtMs: brain.startedAtMs,
    actStartedAtMs: brain.actStartedAtMs,
    readyAtMs,
    breakText: run.bossLooks.isBreakTextVisible,
    breakBar: {
      value: breakBar.valueAt(run.clock.elapsedMs),
      size: breakBar.size,
      breaks: breakBar.breaks,
      brokenUntilMs: breakBar.brokenUntilMs,
    },
  };
}

/** `state().telegraphs`: the ground markers shown now. */
export function buildTelegraphsState(run: GameScene): TestState['telegraphs'] {
  return run.telegraphs.activeList();
}

/** `state().bossSummons`: Thief Bugs summoned by boss skills alive now and run totals. */
export function buildBossSummonsState(run: GameScene): TestState['bossSummons'] {
  return {
    alive: run.bossSkills.summonedAlive(),
    spawned: run.bossSkills.summonsSpawned,
    skipped: run.bossSkills.summonsSkipped,
  };
}
