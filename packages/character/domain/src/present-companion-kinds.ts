import type { CompanionKind } from '@pioneer/rules/sdk';

import type { Companion } from './companion';
import { isCompanionUsable } from './companion-status';
import type { CompanionsPlay } from './companion-status';

/** The kinds the character has a live companion of that is with it and active: absent, absorbed and dead ones are not. */
export function presentCompanionKinds(
  companions: ReadonlyArray<Companion>,
  play: CompanionsPlay,
): ReadonlyArray<CompanionKind> {
  return companions.flatMap((companion) =>
    companion.archived === undefined && isCompanionUsable(play, companion.id) ? [companion.kind] : [],
  );
}
