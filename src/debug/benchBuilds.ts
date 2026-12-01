import type { SkillId } from '../data/skills';
import type { GameScene } from '../run/GameScene';
import { isSkillFlagOn, setSkillEnabled } from '../run/runOverrides';
import { countVisibleOverlays } from './testApi/state/statusLookState';

/** The skill sets the benchmark can run with. */
export type BenchBuild = 'wizard' | 'swordman';

/** Skills a build owns at level 5, in the order added. */
const BUILD_SKILLS: Readonly<Record<BenchBuild, readonly SkillId[]>> = {
  wizard: ['sight', 'magnumBreak'],
  swordman: ['bash', 'magnumBreak', 'provoke', 'endure'],
};

/** Fire Bolt's flag is turned off in the Swordman build: it only sources the bench's own bolts (`fireAt` ignores flags). */
const BOLT_SOURCE: SkillId = 'fireBolt';

/** What a build did during one bench run, read after the last frame. */
export interface BenchBuildReport {
  /** Strike skill hits fired during warm-up and timed frames. */
  strikes: number;
  /** Highest number of Provoke marks visible after a timed frame. */
  provokeMarksMax: number;
  /** Call-outs shown during warm-up and timed frames. */
  callOuts: number;
}

/** A build set up for one bench run. */
export interface BenchBuildRun {
  /** True if walkers pushed out of reach must be put back on their formation points. */
  readonly keepsWalkersInReach: boolean;
  /** Folds in what a timed frame showed. Untimed: called right after the timed step. */
  afterTimedFrame(): void;
  /** Counts since set-up. */
  report(): BenchBuildReport;
  /** Puts the skill flags back as they were. */
  restore(): void;
}

/**
 * Gives the player the build's skills at level 5 (they stay owned afterwards), forces their flags
 * on so the run needs their activity, and refreshes the HUD loadout. Worst case for the area
 * skills: every one fires among the 300 enemies.
 */
export function setUpBenchBuild(scene: GameScene, build: BenchBuild): BenchBuildRun {
  const skillIds = BUILD_SKILLS[build];
  const flagsBefore = skillIds.map((id) => isSkillFlagOn(id));
  const boltFlagBefore = isSkillFlagOn(BOLT_SOURCE);
  for (const id of skillIds) setSkillEnabled(id, true);
  const loadout = scene.skills.loadout;
  for (const id of skillIds) {
    if (loadout.levelOf(id) === 0) loadout.addSkill(id);
    loadout.setLevel(id, 5);
  }
  let addedBoltSource = false;
  if (build === 'swordman') {
    if (loadout.levelOf(BOLT_SOURCE) === 0) {
      loadout.addSkill(BOLT_SOURCE);
      addedBoltSource = true;
    }
    setSkillEnabled(BOLT_SOURCE, false);
  }
  scene.refreshLoadout();

  const strikesBefore = scene.skills.strike.firedCount;
  const callOutsBefore = scene.skills.castLooks.callOutCount();
  let provokeMarksMax = 0;
  return {
    keepsWalkersInReach: build === 'swordman',
    afterTimedFrame: () => {
      if (build !== 'swordman') return;
      provokeMarksMax = Math.max(
        provokeMarksMax,
        countVisibleOverlays(scene.statusLooks).provokeMark,
      );
    },
    report: () => ({
      strikes: scene.skills.strike.firedCount - strikesBefore,
      provokeMarksMax,
      callOuts: scene.skills.castLooks.callOutCount() - callOutsBefore,
    }),
    restore: () => {
      skillIds.forEach((id, index) => setSkillEnabled(id, flagsBefore[index]!));
      // A Fire Bolt the build added stays owned, so its flag stays off: turning it on would make the
      // Swordman fire a magic skill of its own.
      if (build === 'swordman' && !addedBoltSource) setSkillEnabled(BOLT_SOURCE, boltFlagBefore);
    },
  };
}
