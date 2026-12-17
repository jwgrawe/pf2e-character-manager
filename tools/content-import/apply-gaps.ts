/**
 * The pure part of `--apply-gaps <type>[,<type>...]` (ADR-0031): the `markup` and `text` gaps of a committed pack's
 * backlog that the import no longer reports leave the backlog. Both kinds are left out of an entry rather than missing
 * from it (markup keeps its text, an unresolved key adds none), so the committed entries do not change.
 */
import { BacklogGapType, BacklogItemType } from '@pioneer/interop/foundry';
import type { BacklogGap, BacklogItem } from '@pioneer/interop/foundry';

/** The gap types `--apply-gaps` can clear. */
export const CLEARABLE_GAPS: ReadonlySet<string> = new Set([BacklogGapType.Markup, BacklogGapType.Text]);

/** What makes two gaps the same, or `undefined` for a type this never clears. */
function gapId(gap: BacklogGap): string | undefined {
  if (gap.type === BacklogGapType.Markup) {
    return `markup|${gap.markup}`;
  }

  return gap.type === BacklogGapType.Text ? `text|${gap.reason}|${gap.key}` : undefined;
}

/** The pack's entries the import covers, and the gap types to clear. */
export interface GapScope {
  readonly pack: string;
  readonly types: ReadonlySet<string>;
  /** The slugs of the pack's entries the import builds: an entry it does not cover keeps its gaps. */
  readonly imported: ReadonlySet<string>;
}

/** The backlog after the clearing, and how many gaps it cleared. */
export interface ClearedGaps {
  readonly backlog: ReadonlyArray<BacklogItem>;
  readonly cleared: number;
}

/** `backlog` without the gaps of `scope.types` that the import (`fresh`) no longer reports on the same entry, and how many. */
export function withoutAnsweredGaps(
  backlog: ReadonlyArray<BacklogItem>,
  fresh: ReadonlyArray<BacklogItem>,
  scope: GapScope,
): ClearedGaps {
  const reported = new Map(
    fresh.flatMap((item) =>
      item.type === BacklogItemType.Entry && item.pack === scope.pack
        ? [[item.slug, new Set(item.gaps.map((gap) => gapId(gap)))] as const]
        : [],
    ),
  );

  const cleared = new Set<BacklogGap>();

  const kept = backlog.flatMap((item) => {
    if (item.type !== BacklogItemType.Entry || item.pack !== scope.pack || !scope.imported.has(item.slug)) {
      return [item];
    }

    const still = reported.get(item.slug);

    const answered = (gap: BacklogGap): boolean => {
      const id = gapId(gap);

      return id !== undefined && scope.types.has(gap.type) && still?.has(id) !== true;
    };

    const gaps = item.gaps.filter((gap) => !answered(gap));

    for (const gap of item.gaps.filter((each) => answered(each))) {
      cleared.add(gap);
    }

    if (gaps.length === item.gaps.length) {
      return [item];
    }

    return gaps.length === 0 && item.leftOut === undefined ? [] : [{ ...item, gaps }];
  });

  return { backlog: kept, cleared: cleared.size };
}
