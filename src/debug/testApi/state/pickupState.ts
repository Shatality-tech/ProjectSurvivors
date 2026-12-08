import type { GameScene } from '../../../run/GameScene';
import type { TestState } from '../types';

/** `state().elite`: the elite slot's life; zeros while it is not alive. */
export function buildEliteState(run: GameScene): TestState['elite'] {
  const enemies = run.enemies;
  const alive = enemies.eliteAlive();
  const elite = enemies.elite;
  return {
    spawned: run.stages.eliteSpawned,
    alive,
    hp: alive ? elite.hp : 0,
    maxHp: elite.maxHp,
    x: alive ? elite.x : 0,
    y: alive ? elite.y : 0,
    radius: alive ? elite.def.radius : 0,
    phase: alive ? elite.charge.phase : 'chase',
  };
}

/** `state().pickupBuffs`: ms left on the Awakening Potion and the Battle Manual. */
export function buildPickupBuffsState(run: GameScene): TestState['pickupBuffs'] {
  return {
    awakeningMs: run.pickupEffects.awakeningMs,
    battleManualMs: run.pickupEffects.battleManualMs,
  };
}
