/**
 * Writes `--apply-references` (`apply-references.ts`): the references the import now resolves go into the committed
 * entries whose backlog lists them, the archetypes it now builds join the pack, and the answered gaps leave the
 * backlog. Everything else in the pack and its backlog stays as committed.
 */
import path from 'node:path';

import type { PackOutput } from '@pioneer/interop/foundry';
import { ContentLicense } from '@pioneer/rules/sdk';
import * as z from 'zod';

import { withAddedBacklog } from './append-entries.ts';
import {
  dedicationArchetypes,
  newArchetypes,
  wantedReferences,
  withDedicationArchetypes,
  withFilledReferences,
  withoutFilledGaps,
} from './apply-references.ts';
import type { DedicationArchetypes, WantedReferences } from './apply-references.ts';
import { backlogWrite, PACKS_DIRECTORY } from './pack-writes.ts';
import type { PackTargets, PackWrite } from './pack-writes.ts';
import { bySlug, committedBacklog, writeAll } from './write-output.ts';

const ROOT = path.resolve(import.meta.dir, '../..');
const ARCHETYPE_FILE = 'archetype.json';
const MANIFEST = 'pack.json';

const Held = z.looseObject({ slug: z.string() });
const Manifest = z.looseObject({ id: z.string(), license: z.string().optional() });

/** The files written, the references taken and the archetypes added. */
export interface ReferencesOutput {
  readonly written: ReadonlyArray<string>;
  readonly filled: number;
  readonly added: number;
  /** The feats whose archetype no dedication they name gives, by slug. */
  readonly unresolved: ReadonlyArray<string>;
}

/** A kind file of the pack as committed: its path and its entries as read, so they are written back as they were. */
interface KindFile {
  readonly file: string;
  readonly raw: ReadonlyArray<unknown>;
}

async function kindFile(directory: string, name: string): Promise<KindFile> {
  const file = path.posix.join(directory, name);

  return { file, raw: z.array(z.unknown()).parse(await Bun.file(path.join(ROOT, file)).json()) };
}

/** Every committed pack's entries of the kind file `name`. */
async function allPacksEntries(name: string): Promise<ReadonlyArray<unknown>> {
  const glob = new Bun.Glob(`*/${name}`);
  const files = await Array.fromAsync(glob.scan({ cwd: path.join(ROOT, PACKS_DIRECTORY), onlyFiles: true }));

  const parsed = await Promise.all(
    files.map(async (file) =>
      z.array(z.unknown()).parse(await Bun.file(path.join(ROOT, PACKS_DIRECTORY, file)).json()),
    ),
  );

  return parsed.flat();
}

/** The packs of remastered books: the ones under the ORC licence. */
async function remasteredPacks(): Promise<ReadonlySet<string>> {
  const glob = new Bun.Glob(`*/${MANIFEST}`);
  const files = await Array.fromAsync(glob.scan({ cwd: path.join(ROOT, PACKS_DIRECTORY), onlyFiles: true }));

  const manifests = await Promise.all(
    files.map(async (file) => Manifest.parse(await Bun.file(path.join(ROOT, PACKS_DIRECTORY, file)).json())),
  );

  return new Set(manifests.filter(({ license }) => license === ContentLicense.Orc).map(({ id }) => id));
}

async function committedDedications(fields: ReadonlySet<string>): Promise<DedicationArchetypes> {
  if (!fields.has('archetype')) {
    return new Map();
  }

  const [feats, archetypes, remastered] = await Promise.all([
    allPacksEntries('feat.json'),
    allPacksEntries(ARCHETYPE_FILE),
    remasteredPacks(),
  ]);

  return dedicationArchetypes(feats, archetypes, remastered);
}

async function kindFiles(pack: string): Promise<ReadonlyArray<KindFile>> {
  const directory = path.posix.join(PACKS_DIRECTORY, pack);
  const glob = new Bun.Glob('*.json');
  const names = await Array.fromAsync(glob.scan({ cwd: path.join(ROOT, directory), onlyFiles: true }));

  return Promise.all(
    names
      .filter((name) => name !== MANIFEST)
      .toSorted()
      .map(async (name) => kindFile(directory, name)),
  );
}

/** What to take into the committed files: the wanted references and the import's entries to take them from. */
interface Source {
  readonly pack: string;
  readonly output: PackOutput;
  readonly wanted: WantedReferences;
}

/** The files with the references taken, and the gaps they answered. */
interface Filled {
  readonly writes: ReadonlyArray<PackWrite>;
  readonly answered: ReadonlyArray<string>;
  readonly unresolved: ReadonlyArray<string>;
}

function filledFiles(
  files: ReadonlyArray<KindFile>,
  { pack, output, wanted }: Source,
  dedications: DedicationArchetypes,
): Filled {
  const own = output.entries.filter((entry) => entry.pack === pack);
  const fresh = new Map(own.map((entry) => [entry.slug, entry.data]));

  const merges = files.map(({ file, raw }) => {
    const fromImport = withFilledReferences(raw, fresh, wanted);
    const fromDedication = withDedicationArchetypes(fromImport.entries, wanted, dedications);

    return {
      file,
      merge: { entries: fromDedication.entries, filled: [...fromImport.filled, ...fromDedication.filled] },
      unresolved: fromDedication.unresolved,
    };
  });

  return {
    writes: merges.flatMap(({ file, merge }) => (merge.filled.length > 0 ? [{ path: file, json: merge.entries }] : [])),
    answered: merges.flatMap(({ merge }) => merge.filled),
    unresolved: merges.flatMap(({ unresolved }) => unresolved),
  };
}

/** The archetype file with `added` joined to its committed entries, sorted by slug. */
function archetypeWrite(
  pack: string,
  held: ReadonlyArray<unknown>,
  added: ReadonlyArray<{ readonly slug: string }>,
): PackWrite {
  const committed = held.map((json) => ({ slug: Held.parse(json).slug, json }));
  const entries = [...committed, ...added.map((entry) => ({ slug: entry.slug, json: entry }))];

  return {
    path: path.posix.join(PACKS_DIRECTORY, pack, ARCHETYPE_FILE),
    json: entries.toSorted(bySlug).map(({ json }) => json),
  };
}

/** The archetype file's write, and the slugs of the archetypes it adds, when `archetype` is among the fields. */
interface Archetypes {
  readonly writes: ReadonlyArray<PackWrite>;
  readonly slugs: ReadonlySet<string>;
}

function archetypesOf(
  output: PackOutput,
  { pack, files }: { pack: string; files: ReadonlyArray<KindFile> },
): Archetypes {
  const held = files.find(({ file }) => file.endsWith(`/${ARCHETYPE_FILE}`))?.raw ?? [];
  const have = held.map((json) => Held.parse(json));
  const added = newArchetypes(output.entries, pack, have);

  return {
    writes: added.length > 0 ? [archetypeWrite(pack, held, added)] : [],
    slugs: new Set(added.map(({ slug }) => slug)),
  };
}

const NO_ARCHETYPES: Archetypes = { writes: [], slugs: new Set() };

export async function applyReferences(
  output: PackOutput,
  targets: PackTargets,
  fields: ReadonlySet<string>,
): Promise<ReferencesOutput> {
  const { pack } = targets;
  const backlogFile = await committedBacklog(targets);
  const files = await kindFiles(pack);
  const wanted = wantedReferences(backlogFile.backlog, pack, fields);
  const dedications = await committedDedications(fields);
  const { writes, answered, unresolved } = filledFiles(files, { pack, output, wanted }, dedications);
  const archetypes = fields.has('archetype') ? archetypesOf(output, { pack, files }) : NO_ARCHETYPES;
  const kept = withoutFilledGaps(backlogFile.backlog, pack, new Set(answered));
  const backlog = withAddedBacklog(kept, output.backlog, { pack, added: archetypes.slugs });
  const refilled = writes.filter(({ path: file }) => !archetypes.writes.some((each) => each.path === file));

  const all = [
    ...refilled,
    ...archetypes.writes,
    ...(JSON.stringify(backlog) === JSON.stringify(backlogFile.backlog)
      ? []
      : [backlogWrite(pack, backlogFile, backlog)]),
  ];

  return { written: await writeAll([], all), filled: answered.length, added: archetypes.slugs.size, unresolved };
}
