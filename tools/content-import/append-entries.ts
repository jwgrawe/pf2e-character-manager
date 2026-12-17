/**
 * The pure part of `--append-entries` (ADR-0031): the entries the committed backlog lists as left out of the pack,
 * which a translator change now imports, join the committed pack and swap their backlog item for the import's. An entry
 * the pack already holds, and a backlog item of any other entry, stay as committed.
 */
import { BacklogItemType } from '@pioneer/interop/foundry';
import type { BacklogItem } from '@pioneer/interop/foundry';
import type { PackId } from '@pioneer/rules/sdk';

/** The slugs the backlog lists as left out of `pack`. */
export function leftOutSlugs(backlog: ReadonlyArray<BacklogItem>, pack: PackId): ReadonlySet<string> {
  return new Set(
    backlog.flatMap((item) =>
      item.type === BacklogItemType.Entry && item.pack === pack && item.leftOut !== undefined ? [item.slug] : [],
    ),
  );
}

/** The entries of `fresh` that `pack` lacks by slug and its backlog lists as left out: the ones now importable. */
export function importableEntries<Entry extends { readonly pack: PackId; readonly slug: string }>(
  fresh: ReadonlyArray<Entry>,
  {
    pack,
    committed,
    backlog,
  }: {
    readonly pack: PackId;
    readonly committed: ReadonlyArray<{ readonly slug: string }>;
    readonly backlog: ReadonlyArray<BacklogItem>;
  },
): ReadonlyArray<Entry> {
  const have = new Set(committed.map(({ slug }) => slug));
  const leftOut = leftOutSlugs(backlog, pack);

  return fresh.filter((entry) => entry.pack === pack && leftOut.has(entry.slug) && !have.has(entry.slug));
}

/** `backlog` with the items of the `added` slugs of `pack` taken from `fresh` in place of the committed ones. */
export function withAddedBacklog(
  backlog: ReadonlyArray<BacklogItem>,
  fresh: ReadonlyArray<BacklogItem>,
  { pack, added }: { readonly pack: PackId; readonly added: ReadonlySet<string> },
): ReadonlyArray<BacklogItem> {
  const isAdded = (item: BacklogItem): boolean =>
    item.type === BacklogItemType.Entry && item.pack === pack && added.has(item.slug);

  return [...backlog.filter((item) => !isAdded(item)), ...fresh.filter((item) => isAdded(item))];
}
