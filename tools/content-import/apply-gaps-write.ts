/**
 * Writes `--apply-gaps` (`apply-gaps.ts`): the backlog of the committed pack without the markup and text gaps the import
 * no longer reports. No entry file changes.
 */
import type { PackOutput } from '@pioneer/interop/foundry';

import { withoutAnsweredGaps } from './apply-gaps.ts';
import { backlogWrite } from './pack-writes.ts';
import type { PackTargets } from './pack-writes.ts';
import { committedBacklog, writeAll } from './write-output.ts';

/** The files written and the gaps cleared. */
export interface GapsOutput {
  readonly written: ReadonlyArray<string>;
  readonly cleared: number;
}

export async function applyGaps(
  output: PackOutput,
  targets: PackTargets,
  types: ReadonlySet<string>,
): Promise<GapsOutput> {
  const { pack } = targets;
  const committed = await committedBacklog(targets);
  const imported = new Set(output.entries.filter((entry) => entry.pack === pack).map(({ slug }) => slug));
  const { backlog, cleared } = withoutAnsweredGaps(committed.backlog, output.backlog, { pack, types, imported });

  return {
    written: cleared > 0 ? await writeAll([], [backlogWrite(pack, committed, backlog)]) : [],
    cleared,
  };
}
