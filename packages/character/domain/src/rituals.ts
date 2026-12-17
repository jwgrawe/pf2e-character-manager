import type { ContentRegistry } from '@pioneer/rules/rule-elements';
import { ContentKind } from '@pioneer/rules/sdk';
import type { ContentId } from '@pioneer/rules/sdk';
import type { ValueOf } from '@pioneer/shared/kernel';

import { RITUALS_MAX } from './character-document';

/** Why a ritual can't be added to what the character knows: no loaded ritual has the id, or the build lists the most it can. */
export const RitualProblem = {
  UnknownRitual: 'unknownRitual',
  /** The build lists the most rituals it can, and not this one. */
  Full: 'full',
} as const;

export type RitualProblem = ValueOf<typeof RitualProblem>;

/** Whether a loaded pack has a ritual with `id`. */
function hasRitual(registry: ContentRegistry, id: ContentId): boolean {
  return registry.packs.some((pack) =>
    pack.otherEntries.some((entry) => entry.kind === ContentKind.Ritual && entry.id === id),
  );
}

/** Why `ritual` can't be added to `known`, or undefined when it can: a loaded ritual, while fewer than the most are listed. */
export function ritualProblem(
  registry: ContentRegistry,
  known: ReadonlyArray<ContentId>,
  ritual: ContentId,
): RitualProblem | undefined {
  if (!hasRitual(registry, ritual)) {
    return RitualProblem.UnknownRitual;
  }

  return known.length >= RITUALS_MAX && !known.includes(ritual) ? RitualProblem.Full : undefined;
}
