import { ContentId, contentId, contentPackId, SourceKind } from '@pioneer/rules/core';

import type { ContentPack } from './content-pack';
import type { ContentRegistry } from './content-registry';
import type { ContentEntry } from './typed-content-entry';
import { unsupportedPacksOf } from './unsupported-packs';

/** An entry that names others it replaces: the part of a `ContentEntry` supersession reads. */
export type SupersedingEntry = Pick<ContentEntry, 'id' | 'sources' | 'supersedes'>;

/** An official entry that more than one homebrew entry replaces: reported, never guessed between. */
export interface SupersessionConflict {
  readonly target: ContentId;
  /** The entries that each name `target`, in the order they were given. */
  readonly replacers: ReadonlyArray<ContentId>;
}

/** What homebrew entries replace, for one set of packs in force (one character's or one campaign's). */
export interface Supersession {
  /** The entry that finally stands in for `id` after following the chain, or undefined when nothing replaces it. */
  readonly replacementFor: (id: ContentId) => ContentId | undefined;
  /** Whether a picker should leave `id` out because a homebrew entry replaces it. A held pick of it still resolves. */
  readonly isReplaced: (id: ContentId) => boolean;
  /** Entries named by two or more different homebrew entries; none of them is replaced. */
  readonly conflicts: ReadonlyArray<SupersessionConflict>;
  /** Each group of entries that replace one another round in a loop (every id on it); none of them is replaced. */
  readonly cycles: ReadonlyArray<ReadonlyArray<ContentId>>;
}

/** Whether the entry is homebrew; only those replace anything, so a remaster entry's own `supersedes` is left alone. */
function isHomebrew({ sources }: SupersedingEntry): boolean {
  return sources.some((source) => source.kind === SourceKind.Homebrew);
}

/** Each replaced id with the distinct entries that name it, in the order they were given. */
function replacersByTarget(entries: ReadonlyArray<SupersedingEntry>): ReadonlyMap<ContentId, ReadonlyArray<ContentId>> {
  const byTarget = new Map<ContentId, Array<ContentId>>();

  for (const entry of entries) {
    for (const target of isHomebrew(entry) ? (entry.supersedes ?? []) : []) {
      const named = byTarget.get(target) ?? [];

      if (!named.includes(entry.id)) {
        byTarget.set(target, [...named, entry.id]);
      }
    }
  }

  return byTarget;
}

/** Every id that can be reached from `start` by following who replaces whom, over every declared edge. */
function reachableFrom(
  start: ContentId,
  byTarget: ReadonlyMap<ContentId, ReadonlyArray<ContentId>>,
): ReadonlySet<ContentId> {
  const reached = new Set<ContentId>();
  const pending = [...(byTarget.get(start) ?? [])];

  for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
    if (!reached.has(id)) {
      reached.add(id);
      pending.push(...(byTarget.get(id) ?? []));
    }
  }

  return reached;
}

/** The entries on a loop, grouped by the loop they share; found over every declared edge, conflicted or not. */
function loopsIn(byTarget: ReadonlyMap<ContentId, ReadonlyArray<ContentId>>): ReadonlyArray<ReadonlyArray<ContentId>> {
  const reach = new Map([...byTarget.keys()].map((id) => [id, reachableFrom(id, byTarget)]));
  const onLoop = [...reach].flatMap(([id, reached]) => (reached.has(id) ? [id] : []));
  const loops: Array<ReadonlyArray<ContentId>> = [];

  for (const id of onLoop) {
    if (!loops.some((loop) => loop.includes(id))) {
      loops.push(onLoop.filter((other) => reach.get(id)?.has(other) === true && reach.get(other)?.has(id) === true));
    }
  }

  return loops;
}

/** The single entry that replaces `id`, or undefined when none or several do. */
function onlyReplacer(
  id: ContentId,
  byTarget: ReadonlyMap<ContentId, ReadonlyArray<ContentId>>,
): ContentId | undefined {
  const named = byTarget.get(id);

  return named?.length === 1 ? named[0] : undefined;
}

/** The ids from `start` through single replacers, `start` first; it stops before an id it has already passed. */
function chainFrom(
  start: ContentId,
  byTarget: ReadonlyMap<ContentId, ReadonlyArray<ContentId>>,
): ReadonlyArray<ContentId> {
  const chain = [start];

  for (
    let next = onlyReplacer(start, byTarget);
    next !== undefined && !chain.includes(next);
    next = onlyReplacer(next, byTarget)
  ) {
    chain.push(next);
  }

  return chain;
}

/** The entries named by more than one homebrew entry. */
function conflictsIn(byTarget: ReadonlyMap<ContentId, ReadonlyArray<ContentId>>): ReadonlyArray<SupersessionConflict> {
  return [...byTarget].flatMap(([target, replacers]) => (replacers.length > 1 ? [{ target, replacers }] : []));
}

/**
 * Works out what the homebrew `entries` replace. A homebrew entry's `supersedes` hides the entries it names, for
 * whoever has its pack in force: hand this the entries of one character's or campaign's registry, so everyone else
 * sees the official entries unchanged. Chains are followed to the last entry. Two homebrew entries naming one entry
 * are a conflict, and a loop is a cycle, found over every declared edge; both are reported and replace nothing,
 * and neither does a chain that runs into a loop. Stored ids are never rewritten.
 */
export function resolveSupersession(entries: ReadonlyArray<SupersedingEntry>): Supersession {
  const byTarget = replacersByTarget(entries);
  const loops = loopsIn(byTarget);
  const looping = new Set(loops.flat());

  const replaced = new Map<ContentId, ContentId>(
    [...byTarget.keys()].flatMap((target) => {
      const chain = chainFrom(target, byTarget);
      const end = chain.at(-1);

      return end === undefined || end === target || chain.some((id) => looping.has(id)) ? [] : [[target, end]];
    }),
  );

  return {
    replacementFor: (id) => replaced.get(id),
    isReplaced: (id) => replaced.has(id),
    conflicts: conflictsIn(byTarget),
    cycles: loops,
  };
}

/** The ancestries, creatures and statistics of `pack`, which the pack holds as definitions, as the entries they came from. */
function definitionsOf(pack: ContentPack): ReadonlyArray<SupersedingEntry> {
  const definitions = [...pack.ancestries, ...pack.creatures, ...pack.statistics, ...pack.variantRules];

  return definitions.map(({ slug, sources, supersedes }) => ({
    id: ContentId.parse(contentId(pack.id, slug)),
    sources,
    supersedes,
  }));
}

/** What the homebrew entries of the packs in force in `registry` replace. A pack kept only for held picks is not in force. */
export function supersessionOf(registry: ContentRegistry): Supersession {
  const unsupported = unsupportedPacksOf(registry);

  const inForce = registry.packs.filter((pack) => !unsupported.has(contentPackId(pack.id)));

  const entries: Array<SupersedingEntry> = [];

  for (const pack of inForce) {
    entries.push(...pack.otherEntries, ...definitionsOf(pack));
  }

  return resolveSupersession(entries);
}
