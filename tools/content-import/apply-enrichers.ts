/**
 * `just content-import --pack <pack> --book <book> --apply-enrichers`: replaces the inline runs of the committed
 * descriptions that the import now builds with more enrichers (a damage roll, a check, a template, a link that used to be
 * dropped or read as its label) with the import's run, in the file's own text, and swaps each committed entry's
 * `enricher` backlog gaps for the import's. Nothing else in an entry changes (ADR-0031: the committed pack is the source,
 * and later corrections to it stand).
 *
 * A run is replaced only when it reads the same as the import's run apart from those enrichers: the same text once the
 * non-text nodes are left out, and every non-text node it holds is in the import's run, in order. A description with
 * any other difference was fixed by hand, and is skipped whole and named. Check `outcomes` are not compared: they are
 * `--apply-outcomes`'s, and a run that differs only by them is left as it is.
 */
import { isDeepStrictEqual } from 'node:util';

import { BacklogGapType, BacklogItemType } from '@pioneer/interop/foundry';
import type { BacklogGap, BacklogItem } from '@pioneer/interop/foundry';
import { InlineKind } from '@pioneer/rules/sdk';
import { isRecord } from '@pioneer/shared/utils';

import { withoutOutcomes } from './apply-outcomes.ts';
import type { FreshDescriptions } from './apply-outcomes.ts';
import { spansOf } from './json-spans.ts';
import type { SpanNode } from './json-spans.ts';

const INLINE_KINDS: ReadonlySet<string> = new Set(Object.values(InlineKind));
const WHITESPACE = /\s+/gu;

function isInline(node: unknown): node is Readonly<Record<string, unknown>> {
  return isRecord(node) && INLINE_KINDS.has(String(node['type']));
}

/** Both are runs of inline nodes, and one of them holds some. */
function areRuns(left: unknown, right: unknown): left is ReadonlyArray<unknown> {
  return (
    Array.isArray(left) &&
    Array.isArray(right) &&
    left.every((node) => isInline(node)) &&
    right.every((node) => isInline(node)) &&
    left.length + right.length > 0
  );
}

/** The text of a run, a node's label included when `labels`; a line break reads as a space. */
function textOf(run: ReadonlyArray<unknown>, labels: boolean): string {
  return run
    .map((node) => {
      if (!isInline(node)) {
        return '';
      }

      if (node['type'] === InlineKind.Text) {
        return String(node['text']);
      }

      if (node['type'] === InlineKind.LineBreak) {
        return ' ';
      }

      return labels && typeof node['label'] === 'string' ? node['label'] : '';
    })
    .join('')
    .replaceAll(WHITESPACE, ' ')
    .trim();
}

function isEnricherNode(node: unknown): boolean {
  return isInline(node) && node['type'] !== InlineKind.Text && node['type'] !== InlineKind.LineBreak;
}

/** Every node of `held` is in `offered`, in the same order, outcomes aside. */
function isSubsequence(held: ReadonlyArray<unknown>, offered: ReadonlyArray<unknown>): boolean {
  let from = 0;

  return held.every((node) => {
    const found = offered.findIndex(
      (each, at) => at >= from && isDeepStrictEqual(withoutOutcomes(each), withoutOutcomes(node)),
    );

    from = found + 1;

    return found !== -1;
  });
}

/** Whether the committed run reads as the import's run with more enrichers. */
function isEnriched(committed: ReadonlyArray<unknown>, fresh: ReadonlyArray<unknown>): boolean {
  const held = textOf(committed, false);
  const sameText = held === textOf(fresh, false) || held === textOf(fresh, true);

  return (
    sameText &&
    isSubsequence(
      committed.filter((node) => isEnricherNode(node)),
      fresh.filter((node) => isEnricherNode(node)),
    )
  );
}

/** An edit of the committed text: the value from `start` to `end` becomes `insert`. */
interface Edit {
  readonly start: number;
  readonly end: number;
  readonly insert: string;
}

/** The committed value, the import's, and where the committed one sits in the text. */
interface Pair {
  readonly committed: unknown;
  readonly fresh: unknown;
  readonly span: SpanNode | undefined;
}

/** The place of `key` (or index) inside the span of its parent. */
function childSpan(span: SpanNode | undefined, key: string | number): SpanNode | undefined {
  if (span?.kind === 'object' && typeof key === 'string') {
    return span.members.get(key);
  }

  return span?.kind === 'array' && typeof key === 'number' ? span.items[key] : undefined;
}

/** The edits that bring `pair` to the import's runs, or `undefined` when it differs in any other way. */
function editsFor({ committed, fresh, span }: Pair): ReadonlyArray<Edit> | undefined {
  if (isDeepStrictEqual(withoutOutcomes(committed), withoutOutcomes(fresh))) {
    return [];
  }

  if (areRuns(committed, fresh)) {
    // SAFETY: `areRuns` checked both are arrays.
    return span !== undefined && isEnriched(committed, fresh as ReadonlyArray<unknown>)
      ? [{ start: span.start, end: span.end, insert: JSON.stringify(fresh) }]
      : undefined;
  }

  if (Array.isArray(committed) && Array.isArray(fresh) && committed.length === fresh.length) {
    return gathered(
      committed.map((each: unknown, at): Pair => ({ committed: each, fresh: fresh[at], span: childSpan(span, at) })),
    );
  }

  if (
    isRecord(committed) &&
    isRecord(fresh) &&
    isDeepStrictEqual(Object.keys(committed).toSorted(), Object.keys(fresh).toSorted())
  ) {
    return gathered(
      Object.keys(committed).map((key): Pair => ({
        committed: committed[key],
        fresh: fresh[key],
        span: childSpan(span, key),
      })),
    );
  }

  return undefined;
}

/** The edits of every pair, or `undefined` when one of them differs in another way. */
function gathered(pairs: ReadonlyArray<Pair>): ReadonlyArray<Edit> | undefined {
  const all = pairs.map((pair) => editsFor(pair));

  return all.every((edits) => edits !== undefined) ? all.flat() : undefined;
}

/** What the replacement did to a file of committed entries. */
export interface EnrichersReport {
  /** The entries (`<pack>/<slug>`) whose description took runs from the import. */
  readonly changed: ReadonlyArray<string>;
  /** The entries whose description differs from the import's in another way, so were skipped. */
  readonly handFixed: ReadonlyArray<string>;
}

export const NO_ENRICHERS_REPORT: EnrichersReport = { changed: [], handFixed: [] };

/** The committed file `text` and what the replacement did to it. */
export interface EnrichersMerge {
  readonly text: string;
  readonly report: EnrichersReport;
}

function applied(text: string, edits: ReadonlyArray<Edit>): string {
  let edited = text;

  for (const { start, end, insert } of edits.toSorted((left, right) => right.start - left.start)) {
    edited = `${edited.slice(0, start)}${insert}${edited.slice(end)}`;
  }

  return edited;
}

/** The sum of two reports. */
export function addEnrichersReports(left: EnrichersReport, right: EnrichersReport): EnrichersReport {
  return { changed: [...left.changed, ...right.changed], handFixed: [...left.handFixed, ...right.handFixed] };
}

/** What one entry takes: its edits, or `undefined` when its description was fixed by hand; and the entry's name. */
interface EntryMerge {
  readonly edits: ReadonlyArray<Edit> | undefined;
  readonly slug: string;
}

function mergeEntry(entry: unknown, node: SpanNode | undefined, fresh: FreshDescriptions): EntryMerge | undefined {
  const incoming = isRecord(entry) && typeof entry['id'] === 'string' ? fresh.get(entry['id']) : undefined;

  if (!isRecord(entry) || incoming === undefined || entry['description'] === undefined || node === undefined) {
    return undefined;
  }

  const edits = editsFor({ committed: entry['description'], fresh: incoming, span: childSpan(node, 'description') });

  return { edits, slug: `${String(entry['pack'])}/${String(entry['slug'])}` };
}

/**
 * The committed file `text` with the runs of `fresh` that now carry more enrichers put in place of the committed ones.
 * Each run is replaced in the text itself, so every other byte of the file stays as it was.
 */
export function replaceEnrichersInText(text: string, fresh: FreshDescriptions): EnrichersMerge {
  const entries: unknown = JSON.parse(text);
  const tree = spansOf(text);

  if (!Array.isArray(entries) || tree.kind !== 'array') {
    return { text, report: NO_ENRICHERS_REPORT };
  }

  const merges = entries.flatMap((entry: unknown, index) => mergeEntry(entry, tree.items[index], fresh) ?? []);
  const taken = merges.filter(({ edits }) => edits !== undefined && edits.length > 0);

  return {
    text: applied(
      text,
      taken.flatMap(({ edits }) => edits ?? []),
    ),
    report: {
      changed: taken.map(({ slug }) => slug),
      handFixed: merges.filter(({ edits }) => edits === undefined).map(({ slug }) => slug),
    },
  };
}

function isEnricherGap(gap: BacklogGap): boolean {
  return gap.type === BacklogGapType.Enricher;
}

function entryKey(item: { readonly pack: string; readonly slug: string }): string {
  return `${item.pack}/${item.slug}`;
}

/** `gaps` with its enricher gaps swapped for `incoming`, at the place of the first one, or last when it has none. */
function swapped(gaps: ReadonlyArray<BacklogGap>, incoming: ReadonlyArray<BacklogGap>): ReadonlyArray<BacklogGap> {
  const first = gaps.findIndex((gap) => isEnricherGap(gap));

  if (first === -1) {
    return [...gaps, ...incoming];
  }

  return gaps.flatMap((gap, at): ReadonlyArray<BacklogGap> => {
    if (!isEnricherGap(gap)) {
      return [gap];
    }

    return at === first ? incoming : [];
  });
}

/**
 * The backlog with each committed entry's enricher gaps swapped for the import's: the mapped and dropped-on-purpose ones
 * leave. Only entries in `settled` are swapped: the ones the import returned, whose description was taken or already
 * read as the import's. An item left with no gap and no reason to be left out goes. Other gaps and items stay as they
 * were.
 */
export function withEnricherGaps(
  backlog: ReadonlyArray<BacklogItem>,
  fresh: ReadonlyArray<BacklogItem>,
  settled: ReadonlySet<string>,
): ReadonlyArray<BacklogItem> {
  const incoming = new Map(
    fresh.flatMap((item): Array<readonly [string, ReadonlyArray<BacklogGap>]> =>
      item.type === BacklogItemType.Entry ? [[entryKey(item), item.gaps.filter((gap) => isEnricherGap(gap))]] : [],
    ),
  );

  return backlog.flatMap((item): ReadonlyArray<BacklogItem> => {
    if (item.type !== BacklogItemType.Entry || !settled.has(entryKey(item))) {
      return [item];
    }

    const held = item.gaps.filter((gap) => isEnricherGap(gap));
    const offered = incoming.get(entryKey(item)) ?? [];

    if (isDeepStrictEqual(held, offered)) {
      return [item];
    }

    const gaps = swapped(item.gaps, offered);

    return gaps.length === 0 && item.leftOut === undefined ? [] : [{ ...item, gaps }];
  });
}

/** How many enricher gaps the backlog lists. */
export function enricherGapCount(backlog: ReadonlyArray<BacklogItem>): number {
  return backlog.reduce(
    (total, item) =>
      total + (item.type === BacklogItemType.Entry ? item.gaps.filter((gap) => isEnricherGap(gap)).length : 0),
    0,
  );
}
