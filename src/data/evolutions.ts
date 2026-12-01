import type { RestRegen } from '../player/rules/regen';

/** Identifier of an evolution; also the key in `EVOLUTIONS`. */
export type EvolutionId = 'tensionRelax';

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

/** An evolution entry. Skill evolutions join this union with the first one. */
export type EvolutionDef = PassiveEvolutionDef;

/** All evolutions. They are never normal level-up cards: only a ready recipe offers one. */
export const EVOLUTIONS: Readonly<Record<EvolutionId, EvolutionDef>> = {
  tensionRelax: {
    id: 'tensionRelax',
    name: 'Tension Relax',
    kind: 'passive',
    effect: '+3 HP/s, x3 after 2 s unhurt',
    restRegen: { hpPerSecond: 3, multiplier: 3, afterMs: 2000 },
  },
};
