/** Title and effect text of a level-up card. */
export interface EvolutionCardText {
  readonly title: string;
  readonly effect: string;
}

/**
 * Text of the highlighted evolution card: the evolution's name as the title, then its effect and,
 * on a second line, the recipe ("Base + Partner").
 */
export function describeEvolutionCard(
  name: string,
  effect: string,
  baseName: string,
  partnerName: string,
): EvolutionCardText {
  return { title: name, effect: `${effect}\n${baseName} + ${partnerName}` };
}
