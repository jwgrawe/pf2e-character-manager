import { HitPoints } from '@pioneer/rules/sdk';

import type { CharacterDocument } from './character-document';
import { characterVitals } from './character-statistics';
import type { StatisticSources } from './character-statistics';
import type { HitPointLoss } from './hit-point-edits';

/** What the character's `LoseHitPoints` elements cost, in all and unrecoverable; none when nothing is lost. */
export function hitPointLossOf(sources: StatisticSources, document: CharacterDocument): HitPointLoss {
  const lost = characterVitals(sources, document)?.lostHitPoints;

  return { lost: lost?.lost ?? HitPoints.parse(0), unrecoverable: lost?.unrecoverable ?? HitPoints.parse(0) };
}
