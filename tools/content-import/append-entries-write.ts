/**
 * Writes `--append-entries` (`append-entries.ts`): the entries the committed backlog lists as left out and a re-run now
 * imports join the pack's kind files, and their backlog items are swapped for the re-run's. Everything else in the pack
 * and its backlog stays as committed.
 */
import path from 'node:path';

import type { PackOutput } from '@pioneer/interop/foundry';
import { ContentEntryFile } from '@pioneer/rules/rule-elements';
import * as z from 'zod';

import { slugsOf } from './append-creatures.ts';
import { importableEntries, withAddedBacklog } from './append-entries.ts';
import { backlogWrite, PACKS_DIRECTORY } from './pack-writes.ts';
import type { PackTargets, PackWrite } from './pack-writes.ts';
import { bySlug, committedBacklog, committedEntries, writeAll } from './write-output.ts';
import type { AppendedOutput } from './write-output.ts';

const ROOT = path.resolve(import.meta.dir, '../..');

/** A committed entry's slug, and its JSON as read. */
interface HeldEntry {
  readonly slug: string;
  readonly json: unknown;
}

/** The entries as committed in `file` and as read, so they are written back with their key order and layout. */
async function committedFile(file: string): Promise<ReadonlyArray<HeldEntry>> {
  const source = Bun.file(path.join(ROOT, file));
  const exists = await source.exists();
  const raw: unknown = exists ? await source.json() : [];
  const entries = ContentEntryFile.parse(raw);
  const rawEntries = z.array(z.unknown()).parse(raw);

  return entries.map(({ slug }, index) => ({ slug, json: rawEntries[index] }));
}

export async function appendEntries(output: PackOutput, targets: PackTargets): Promise<AppendedOutput> {
  const { pack } = targets;
  const backlogFile = await committedBacklog(targets);
  const committed = await committedEntries(targets);
  const fresh = importableEntries(output.entries, { pack, committed, backlog: backlogFile.backlog });
  const kinds = [...new Set(fresh.map(({ kind }) => kind))];

  const entryWrites = await Promise.all(
    kinds.map(async (kind): Promise<PackWrite> => {
      const file = path.posix.join(PACKS_DIRECTORY, pack, `${kind}.json`);
      const held = await committedFile(file);
      const added = fresh.filter((entry) => entry.kind === kind).map((entry) => ({ slug: entry.slug, json: entry }));

      return { path: file, json: [...held, ...added].toSorted(bySlug).map(({ json }) => json) };
    }),
  );

  const backlog = withAddedBacklog(backlogFile.backlog, output.backlog, { pack, added: slugsOf(fresh) });
  const backlogWrites = fresh.length > 0 ? [backlogWrite(pack, backlogFile, backlog)] : [];
  const written = await writeAll([], [...entryWrites, ...backlogWrites]);

  return { written, added: fresh.length, present: 0 };
}
