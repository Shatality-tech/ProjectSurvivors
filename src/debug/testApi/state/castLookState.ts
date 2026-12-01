import type { GameScene } from '../../../run/GameScene';
import type { TestState } from '../types';

/** `state().castCircle`: the casting circle under the player; null before a run exists. Allocates: tests only. */
export function buildCastCircleState(run: GameScene): TestState['castCircle'] {
  const looks = run.skills.castLooks;
  return { ...looks.circleReadout(), feetY: looks.feetY() };
}

/** `state().callOut`: the skill name over the player's head; null before a run exists. Allocates: tests only. */
export function buildCallOutState(run: GameScene): TestState['callOut'] {
  return run.skills.castLooks.callOutReadout();
}
