import type { RestRegen } from '../player/rules/regen';
import type { SkillId } from './skills';

/** Identifier of an evolution; also the key in `EVOLUTIONS`. */
export type EvolutionId = 'tensionRelax' | 'sonicWave';

/** An evolution that is a passive: no level, a card text, and the effect it applies. */
export interface PassiveEvolutionDef {
  readonly id: EvolutionId;
  readonly name: string;
  readonly kind: 'passive';
  /** Card text of the evolution card. */
  readonly effect: string;
  /** Regeneration earned by staying unhurt (docs/design-numbers.md section 16). */
  readonly restRegen: RestRegen;
}

/**
 * An evolution that is a skill: it takes its base skill's loadout slot. `skill` is the skill it
 * becomes (in `SKILLS`, in no class pool and no upgrade entry, so never a normal card).
 */
export interface SkillEvolutionDef {
  readonly id: EvolutionId;
  readonly name: string;
  readonly kind: 'skill';
  readonly skill: SkillId;
  /** Card text of the evolution card. */
  readonly effect: string;
}

/** An evolution entry: a passive or a skill. */
export type EvolutionDef = PassiveEvolutionDef | SkillEvolutionDef;

/** All evolutions. They are never normal level-up cards: only a ready recipe offers one. */
export const EVOLUTIONS: Readonly<Record<EvolutionId, EvolutionDef>> = {
  tensionRelax: {
    id: 'tensionRelax',
    name: 'Tension Relax',
    kind: 'passive',
    effect: '+3 HP/s, x3 after 2 s unhurt',
    restRegen: { hpPerSecond: 3, multiplier: 3, afterMs: 2000 },
  },
  sonicWave: {
    id: 'sonicWave',
    name: 'Sonic Wave',
    kind: 'skill',
    skill: 'sonicWave',
    effect: 'Blade wave: 260 px line, 40 dmg, 25% stun',
  },
};
