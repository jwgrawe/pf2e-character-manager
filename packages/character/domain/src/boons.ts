import type { ContentRegistry } from '@pioneer/rules/rule-elements';
import type { ContentId } from '@pioneer/rules/sdk';
import type { ValueOf } from '@pioneer/shared/kernel';

import { BOONS_MAX } from './character-document';
import { effectContent } from './effects';

/** Why a boon can't be added to the build: no loaded effect has the id, or the build lists the most it can. */
export const BoonProblem = {
  UnknownEffect: 'unknownEffect',
  /** The build lists the most boons it can, and not this one. */
  Full: 'full',
} as const;

export type BoonProblem = ValueOf<typeof BoonProblem>;

/** Why `boon` can't be added to `held`, or undefined when it can: a loaded effect, while fewer than the most are listed. */
export function boonProblem(
  registry: ContentRegistry,
  held: ReadonlyArray<ContentId>,
  boon: ContentId,
): BoonProblem | undefined {
  if (!effectContent(registry).has(boon)) {
    return BoonProblem.UnknownEffect;
  }

  return held.length >= BOONS_MAX && !held.includes(boon) ? BoonProblem.Full : undefined;
}
