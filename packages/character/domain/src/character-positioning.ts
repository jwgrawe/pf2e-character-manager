import { positioningInPlay, positioningLines } from '@pioneer/rules/engine';
import type { PositioningLine } from '@pioneer/rules/engine';

import type { CharacterDocument } from './character-document';
import { rulesInPlay } from './character-statistics';
import type { StatisticSources } from './character-statistics';

/**
 * What the character's rules in play change about flanking, reactions and latching, as lines: the `FlankingOverride`,
 * `ReactionBlock` and `Latch` of a companion's Support Benefit while it is supporting.
 */
export function characterPositioning(
  document: CharacterDocument,
  sources: Pick<StatisticSources, 'registry' | 'slots' | 'variants' | 'inputs'>,
): ReadonlyArray<PositioningLine> {
  return positioningLines(positioningInPlay(rulesInPlay(document, sources)));
}
