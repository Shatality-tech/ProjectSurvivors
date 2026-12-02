import { PASSIVES } from '../../../data/passives';
import type { PassiveId } from '../../../progression/rules/passives';
import type { GameScene } from '../../../run/GameScene';
import type { TestState } from '../types';

/**
 * `state().timedBonuses`: one entry per owned skill that grants a timed bonus (Magnum Break), in
 * the order taken. Allocates: tests only.
 */
export function buildTimedBonusesState(run: GameScene): NonNullable<TestState['timedBonuses']> {
  const bonuses = run.skills.timedBonuses;
  const entries: NonNullable<TestState['timedBonuses']> = [];
  for (let slot = 0; slot < bonuses.slotCount(); slot++) {
    entries.push({
      skill: bonuses.skillAt(slot),
      active: bonuses.isActiveAt(slot),
      untilMs: bonuses.untilMsAt(slot),
      glowVisible: bonuses.isGlowVisibleAt(slot),
      playerTinted: bonuses.isPlayerTinted(),
      overlayVisible: bonuses.isOverlayVisible(),
    });
  }
  return entries;
}

/**
 * `state().buffs`: one entry per owned buff skill (Endure), in the order taken. `active` is read
 * against the run clock, `readyAtMs` from the skill's cooldown. Allocates: tests only.
 */
export function buildBuffsState(run: GameScene): NonNullable<TestState['buffs']> {
  const buffs = run.skills.buff;
  const nowMs = run.clock.elapsedMs;
  const entries: NonNullable<TestState['buffs']> = [];
  for (const skill of run.skills.loadout.skills) {
    const buff = skill.def.selfBuff;
    if (skill.def.kind !== 'buff' || buff === null) continue;
    const slot = buffs.slotOf(skill.def.id);
    const untilMs = buffs.activeUntilMsAt(slot);
    entries.push({
      skill: skill.def.id,
      trigger: buff.trigger,
      active: nowMs < untilMs,
      untilMs,
      readyAtMs: skill.cooldown.readyAtMs(),
      pulses: buffs.pulseCountAt(slot),
      auraVisible: buffs.isAuraVisibleAt(slot),
      iconVisible: buffs.isIconVisibleAt(slot),
      iconBottomY: buffs.iconBottomYAt(slot),
      auraScale: buffs.auraScaleAt(slot),
    });
  }
  return entries;
}

/** `state().novas`: one entry per owned nova skill, in the order taken. Allocates: tests only. */
export function buildNovasState(run: GameScene): NonNullable<TestState['novas']> {
  const nova = run.skills.nova;
  const entries: NonNullable<TestState['novas']> = [];
  for (let slot = 0; slot < nova.slotCount(); slot++) {
    entries.push({
      skill: nova.skillAt(slot),
      textureKey: nova.textureKeyAt(slot),
      ringVisible: nova.isRingVisible(slot),
      ringScale: nova.ringScaleAt(slot),
      look: nova.lookAt(slot),
    });
  }
  return entries;
}

/**
 * `state().passives`: the levels of the passives this run's class can be offered (the shared ones,
 * plus the class passives it lists). Allocates: tests only.
 */
export function buildPassivesState(run: GameScene): Partial<Record<PassiveId, number>> {
  const levels = run.passives.levels();
  const offered = new Set<PassiveId>(run.player.character.classPassives);
  const shown: Partial<Record<PassiveId, number>> = {};
  for (const id of Object.keys(PASSIVES) as PassiveId[]) {
    if (!PASSIVES[id].classOnly || offered.has(id)) shown[id] = levels[id];
  }
  return shown;
}
