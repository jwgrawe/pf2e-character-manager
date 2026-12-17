/**
 * `bun tools/content-import/apply-prerequisites.ts [--check]` (engine backlog E24): every committed feat with printed
 * prerequisites and no `prerequisitePredicate` (or, with several clauses, no `prerequisiteClauses`) takes what the
 * catalog's prerequisite matcher reads from its text, read against the names of every official pack. A field a feat
 * already has is never touched, so a hand correction stays; nothing else in a pack changes. With `--check` it only
 * reports what it would write, by pack and shape, and exits 1 when there is anything.
 */
import path from 'node:path';

import { prerequisiteMatches } from '@pioneer/rules/catalog';
import { officialPacks } from '@pioneer/rules/catalog/official-packs';
import { Predicate, PrerequisiteClause } from '@pioneer/rules/sdk';
import type { PrerequisiteMatch } from '@pioneer/rules/catalog';
import * as z from 'zod';

import { canonicalJson } from './canonical-json.ts';
import { PACKS_DIRECTORY } from './pack-writes.ts';

const ROOT = path.resolve(import.meta.dir, '../..');
const FEAT_FILE = 'feat.json';

const RawFeat = z.looseObject({ slug: z.string(), kind: z.string(), data: z.looseObject({}) });

/** The fields a match sets on a committed feat's `data`, encoded as the pack files write them. */
export function matchFields(match: PrerequisiteMatch): Record<string, unknown> {
  return {
    ...(match.prerequisitePredicate === undefined
      ? {}
      : { prerequisitePredicate: z.encode(Predicate, match.prerequisitePredicate) }),
    ...(match.prerequisiteClauses === undefined
      ? {}
      : {
          // A clause that can't be checked has no predicate; JSON has no undefined, so the member is left out.
          prerequisiteClauses: match.prerequisiteClauses.map(({ text, predicate }) =>
            z.encode(PrerequisiteClause, predicate === undefined ? { text } : { text, predicate }),
          ),
        }),
  };
}

/**
 * `raw` (a pack's committed `feat.json`) with each match's fields added to its feat's `data`; a field the feat already
 * has is kept as committed. The number of feats changed comes with it.
 */
export function withPrerequisites(
  raw: ReadonlyArray<unknown>,
  matches: ReadonlyMap<string, PrerequisiteMatch>,
): { readonly entries: ReadonlyArray<unknown>; readonly changed: number } {
  let changed = 0;

  const entries = raw.map((entry) => {
    const feat = RawFeat.safeParse(entry);
    const match = feat.success && feat.data.kind === 'feat' ? matches.get(feat.data.slug) : undefined;

    if (!feat.success || match === undefined) {
      return entry;
    }

    const fields = Object.entries(matchFields(match)).filter(([field]) => !(field in feat.data.data));

    if (fields.length === 0) {
      return entry;
    }

    changed += 1;

    // Spread from the entry as read, not as parsed, so its members keep the order the file has them in.
    return { ...(entry as Record<string, unknown>), data: { ...feat.data.data, ...Object.fromEntries(fields) } };
  });

  return { entries, changed };
}

async function main(): Promise<void> {
  const check = process.argv.includes('--check');
  const entries = (await Promise.all(officialPacks.map(async (loader) => (await loader.load()).entries))).flat();
  const byPack = Map.groupBy(prerequisiteMatches(entries), ({ entry }) => entry.slice(0, entry.indexOf('/')));
  let total = 0;

  for (const [pack, matches] of [...byPack].toSorted(([left], [right]) => left.localeCompare(right))) {
    const file = path.join(ROOT, PACKS_DIRECTORY, pack, FEAT_FILE);
    const raw = z.array(z.unknown()).parse(await Bun.file(file).json());
    const bySlug = new Map(matches.map((match) => [match.entry.slice(match.entry.indexOf('/') + 1), match]));
    const { entries: written, changed } = withPrerequisites(raw, bySlug);

    total += changed;
    console.log(`${pack}: ${changed} feats`);

    if (!check && changed > 0) {
      await Bun.write(file, canonicalJson(written));
    }
  }

  console.log(`${check ? 'would change' : 'changed'} ${total} feats`);

  if (check && total > 0) {
    process.exitCode = 1;
  }
}

if (import.meta.main) {
  await main();
}
