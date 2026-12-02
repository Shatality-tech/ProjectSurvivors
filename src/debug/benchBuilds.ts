import { SKILLS, type SkillId } from '../data/skills';
import type { GameScene } from '../run/GameScene';
import { isSkillFlagOn, setSkillEnabled } from '../run/runOverrides';
import { countVisibleOverlays } from './testApi/state/statusLookState';

/** The skill sets the benchmark can run with. */
export type BenchBuild = 'wizard' | 'knight';

/** Skills a build adds, in the order added (wizard at level 5, knight at max level). */
const BUILD_SKILLS: Readonly<Record<BenchBuild, readonly SkillId[]>> = {
  wizard: ['sight', 'magnumBreak'],
  knight: [
    'clashingSpiral',
    'hundredSpears',
    'stormBlast',
    'dragonBreath',
    'ignitionBreak',
    'frenzy',
  ],
};

/**
 * The Knight's start skill is swapped for its evolution first (Bash must not stay next to Sonic
 * Wave), as a level-up evolution would.
 */
const KNIGHT_START_SWAP = { base: 'bash', evolved: 'sonicWave' } as const satisfies {
  base: SkillId;
  evolved: SkillId;
};

/** Level the wizard build runs its skills at. */
const WIZARD_SKILL_LEVEL = 5;

/** Fire Bolt's flag is turned off in the Knight build: it only sources the bench's own bolts (`fireAt` ignores flags). */
const BOLT_SOURCE: SkillId = 'fireBolt';

/** What a build did during one bench run, read after the last frame. */
export interface BenchBuildReport {
  /** Strike skill hits fired during warm-up and timed frames. */
  strikes: number;
  /** Line skill casts (Pierce-style thrusts). */
  lineCasts: number;
  /** Cone skill casts. */
  coneCasts: number;
  /** Boomerang throws (printed only: a free throw is a roll). */
  boomerangThrows: number;
  /** Landing blasts of launched enemies. */
  landingBlasts: number;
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
  const skillIds =
    build === 'knight' ? [KNIGHT_START_SWAP.evolved, ...BUILD_SKILLS.knight] : BUILD_SKILLS[build];
  const flagsBefore = skillIds.map((id) => isSkillFlagOn(id));
  for (const id of skillIds) setSkillEnabled(id, true);
  const loadout = scene.skills.loadout;
  // Only when Bash is still owned: a wizard page or a second bench call has nothing to swap (the
  // loop below adds Sonic Wave if it is missing).
  if (build === 'knight' && loadout.levelOf(KNIGHT_START_SWAP.base) > 0) {
    loadout.replaceSkill(KNIGHT_START_SWAP.base, KNIGHT_START_SWAP.evolved);
  }
  for (const id of skillIds) {
    if (loadout.levelOf(id) === 0) loadout.addSkill(id);
    const level = build === 'knight' ? SKILLS[id].upgrades.length + 1 : WIZARD_SKILL_LEVEL;
    // setLevel has no max check, and an evolved skill (no upgrades) is already at level 1.
    if (level > 1) loadout.setLevel(id, level);
  }
  // A player that does not own Fire Bolt (e.g. a Knight) gets it as the bench's bolt source, with its
  // flag off so it never fires on its own. An owned one is left alone.
  if (loadout.levelOf(BOLT_SOURCE) === 0) {
    loadout.addSkill(BOLT_SOURCE);
    setSkillEnabled(BOLT_SOURCE, false);
  }
  scene.refreshLoadout();

  const strikesBefore = scene.skills.strike.firedCount;
  const lineCastsBefore = scene.skills.line.firedCount;
  const coneCastsBefore = scene.skills.cone.firedCount;
  const throwsBefore = scene.skills.bounce.thrownCount;
  const blastsBefore = scene.skills.strike.landings.blastCount;
  const callOutsBefore = scene.skills.castLooks.callOutCount();
  let provokeMarksMax = 0;
  return {
    keepsWalkersInReach: build === 'knight',
    afterTimedFrame: () => {
      if (build !== 'knight') return;
      provokeMarksMax = Math.max(
        provokeMarksMax,
        countVisibleOverlays(scene.statusLooks).provokeMark,
      );
    },
    report: () => ({
      strikes: scene.skills.strike.firedCount - strikesBefore,
      lineCasts: scene.skills.line.firedCount - lineCastsBefore,
      coneCasts: scene.skills.cone.firedCount - coneCastsBefore,
      boomerangThrows: scene.skills.bounce.thrownCount - throwsBefore,
      landingBlasts: scene.skills.strike.landings.blastCount - blastsBefore,
      provokeMarksMax,
      callOuts: scene.skills.castLooks.callOutCount() - callOutsBefore,
    }),
    restore: () => {
      // A Fire Bolt the build added stays owned with its flag off: turning it on would make the
      // Knight fire a magic skill of its own.
      skillIds.forEach((id, index) => setSkillEnabled(id, flagsBefore[index]!));
    },
  };
}
