/**
 * Takes the rules a re-run of the import gives into the committed pack (`apply-rules.ts`), writes the backlog beside the
 * pin, and prints every file in the one canonical layout (`canonical-json.ts`) so a re-run is a clean diff. A committed
 * pack is never replaced.
 */
import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';

import { ImportFile } from '@pioneer/interop/foundry';
import type { PackOutput } from '@pioneer/interop/foundry';
import { ContentEntryFile } from '@pioneer/rules/rule-elements';
import type { ContentEntry } from '@pioneer/rules/rule-elements';
import { tabledRule } from '@pioneer/rules/sdk';
import type { ContentId } from '@pioneer/rules/sdk';
import { Glob } from 'bun';

import { CREATURE_FILE, creaturesOf, mergeCreatures, slugsOf, withCreatureBacklog } from './append-creatures.ts';
import { withDescriptionGaps, withFilledDescriptions } from './apply-descriptions.ts';
import { addOutcomesToText } from './apply-outcomes.ts';
import type { FreshDescriptions } from './apply-outcomes.ts';
import { mergeRulesIntoText } from './apply-rules-text.ts';
import { clearAppliedGaps, gappedEntries, mergeRules } from './apply-rules.ts';
import type { RulesMerge } from './apply-rules.ts';
import { canonicalJson } from './canonical-json.ts';
import { addReports, NO_REPORT } from './outcomes-report.ts';
import type { OutcomesReport } from './outcomes-report.ts';
import { backlogPath, backlogWrite, importedDirectory, PACKS_DIRECTORY } from './pack-writes.ts';
import type { PackTargets, PackWrite } from './pack-writes.ts';

const ROOT = path.resolve(import.meta.dir, '../..');
const MANIFEST = 'pack.json';

/** The files below `directory` (relative to the root) matching `pattern`, as root-relative paths; none if it is absent. */
async function scan(pattern: string, directory: string): Promise<ReadonlyArray<string>> {
  const cwd = path.join(ROOT, directory);

  const present = await stat(cwd)
    .then((stats) => stats.isDirectory())
    .catch(() => false);

  const found = present ? await Array.fromAsync(new Glob(pattern).scan({ cwd, onlyFiles: true })) : [];

  return found.map((file) => path.posix.join(directory, file.split(path.sep).join('/')));
}

/** The ids of what this pack's earlier runs added to the vocabulary pack, which this run replaces. */
export async function previousImport(targets: PackTargets): Promise<ReadonlySet<ContentId>> {
  const files = await scan('*.json', importedDirectory(targets));

  const entries = await Promise.all(
    files.map(async (file) => ContentEntryFile.parse(await Bun.file(path.join(ROOT, file)).json())),
  );

  return new Set(entries.flat().map(({ id }) => id));
}

/** The entries committed in the target pack, which this run replaces; its page numbers and AoN links carry over. */
export async function committedEntries({ pack }: PackTargets): Promise<ReadonlyArray<ContentEntry>> {
  const files = await scan('*.json', path.posix.join(PACKS_DIRECTORY, pack));
  const entryFiles = files.filter((file) => path.posix.basename(file) !== MANIFEST);

  const entries = await Promise.all(
    entryFiles.map(async (file) => ContentEntryFile.parse(await Bun.file(path.join(ROOT, file)).json())),
  );

  return entries.flat();
}

async function write({ path: file, json }: PackWrite): Promise<void> {
  await mkdir(path.dirname(path.join(ROOT, file)), { recursive: true });
  await Bun.write(path.join(ROOT, file), canonicalJson(file.startsWith(PACKS_DIRECTORY) ? tabledRule(json) : json));
}

/** Writes the committed file `text` as its entries print in the canonical layout. */
async function writeCanonical(file: string, text: string): Promise<void> {
  await Bun.write(path.join(ROOT, file), canonicalJson(JSON.parse(text)));
}

/** The pack's committed pin and backlog. */
export async function committedBacklog({ pack }: PackTargets): Promise<ImportFile> {
  const json: unknown = await Bun.file(path.join(ROOT, backlogPath(pack))).json();

  return ImportFile.parse(json);
}

/** The files `applyRules` wrote, and how many entries gained rules. */
export interface AppliedOutput {
  readonly written: ReadonlyArray<string>;
  readonly applied: number;
}

/** A committed file and the text to write to it. */
interface PackText {
  readonly path: string;
  readonly text: string;
}

/** The committed entry files of the target pack that `merge` touches, with its rules laid into their text. */
async function mergedEntryFiles(targets: PackTargets, merge: RulesMerge): Promise<ReadonlyArray<PackText>> {
  const directory = path.posix.join(PACKS_DIRECTORY, targets.pack);
  const scanned = await scan('*.json', directory);
  const files = scanned.filter((file) => path.posix.basename(file) !== MANIFEST);

  const changed = await Promise.all(
    files.map(async (file) => {
      const text = await Bun.file(path.join(ROOT, file)).text();
      const merged = mergeRulesIntoText(text, merge);

      return merged === text ? [] : [{ path: file, text: merged }];
    }),
  );

  return changed.flat();
}

/** The gapped entries the import holds, whose gaps may be cleared. */
function importedGaps(output: PackOutput, gapped: ReadonlySet<string>): ReadonlySet<string> {
  const imported = new Set(output.entries.map(({ pack, slug }) => `${pack}/${slug}`));

  return new Set([...gapped].filter((entry) => imported.has(entry)));
}

/** Writes `texts` and `writes` in the canonical layout and returns their paths. */
export async function writeAll(
  texts: ReadonlyArray<PackText>,
  writes: ReadonlyArray<PackWrite>,
): Promise<ReadonlyArray<string>> {
  await Promise.all(texts.map(async ({ path: file, text }) => writeCanonical(file, text)));
  await Promise.all(writes.map(async (each) => write(each)));

  return [...texts, ...writes].map(({ path: file }) => file);
}

/**
 * Takes the import's rules of `keys` into the committed pack files (`apply-rules.ts`), clears their gaps from the
 * backlog.
 */
export async function applyRules(
  output: PackOutput,
  targets: PackTargets,
  keys: ReadonlySet<string>,
): Promise<AppliedOutput> {
  const file = await committedBacklog(targets);
  const { backlog } = file;
  const committed = await committedEntries(targets);
  const gapped = gappedEntries(backlog, keys);
  const merge = mergeRules(committed, output.entries, { gapped, keys });
  const merged = importedGaps(output, gapped);
  const remaining = clearAppliedGaps(backlog, output.backlog, { merged, keys });
  const cleared = backlogWrite(targets.pack, file, remaining);
  const files = await mergedEntryFiles(targets, merge);
  const written = await writeAll(files, [cleared]);

  return { written, applied: merge.size };
}

/** The files `applyOutcomes` wrote, and what the merge did. */
export interface OutcomesOutput {
  readonly written: ReadonlyArray<string>;
  readonly report: OutcomesReport;
}

/** A committed file, its text once the outcomes are in, and what that did. */
interface FileMerge {
  readonly file: string;
  readonly text: string;
  readonly report: OutcomesReport;
}

/** The import's description of each entry, by id. */
function freshDescriptions(output: PackOutput): FreshDescriptions {
  return new Map(output.entries.map((entry) => [entry.id, entry.description]));
}

/** Each entry file of the target pack with the outcomes of `fresh` in its text. */
async function outcomeMerges(fresh: FreshDescriptions, targets: PackTargets): Promise<ReadonlyArray<FileMerge>> {
  const directory = path.posix.join(PACKS_DIRECTORY, targets.pack);
  const scanned = await scan('*.json', directory);
  const files = scanned.filter((file) => path.posix.basename(file) !== MANIFEST);

  return Promise.all(
    files.map(async (file): Promise<FileMerge> => {
      const merge = addOutcomesToText(await Bun.file(path.join(ROOT, file)).text(), fresh);

      return { file, text: merge.text, report: merge.report };
    }),
  );
}

function totalReport(merges: ReadonlyArray<FileMerge>): OutcomesReport {
  let report = NO_REPORT;

  for (const each of merges) {
    report = addReports(report, each.report);
  }

  return report;
}

/**
 * Adds the outcomes the import builds for each check to the committed descriptions (`apply-outcomes.ts`), in the files'
 * own text, and prints the entry files that changed in the canonical layout. The backlog stays as it is.
 */
export async function applyOutcomes(output: PackOutput, targets: PackTargets): Promise<OutcomesOutput> {
  const merged = await outcomeMerges(freshDescriptions(output), targets);
  const changed = merged.filter(({ report }) => report.added > 0);
  await Promise.all(changed.map(async ({ file, text }) => writeCanonical(file, text)));
  const written = changed.map(({ file }) => file);

  return { written, report: totalReport(merged) };
}

/** The files `applyDescriptions` wrote, and how many entries it filled. */
export interface DescribedOutput {
  readonly written: ReadonlyArray<string>;
  readonly filled: number;
}

/** A vocabulary kind file, its entries once the empty descriptions are filled, and how many were. */
interface KindFill {
  readonly file: string;
  readonly entries: ReadonlyArray<unknown>;
  readonly filled: number;
}

/** Each kind file of the kinds in the vocabulary this pack's earlier runs added, with its empty descriptions filled. */
async function filledKindFiles(
  fresh: FreshDescriptions,
  targets: PackTargets,
  kinds: ReadonlySet<string>,
): Promise<ReadonlyArray<KindFill>> {
  const files = await scan('*.json', importedDirectory(targets));

  return Promise.all(
    files.map(async (file): Promise<KindFill> => {
      const entries = ContentEntryFile.parse(await Bun.file(path.join(ROOT, file)).json());
      const merge = withFilledDescriptions(entries, fresh, kinds);

      return { file, entries: merge.entries, filled: merge.filled };
    }),
  );
}

/**
 * Fills the empty descriptions of the vocabulary entries of `kinds` this pack's earlier runs added to the vocabulary
 * pack (`apply-descriptions.ts`), and replaces the `missing-description` items of the pack's backlog with the ones the
 * import still has. Nothing else in the entries or the backlog changes.
 */
export async function applyDescriptions(
  output: PackOutput,
  targets: PackTargets,
  kinds: ReadonlySet<string>,
): Promise<DescribedOutput> {
  const filledFiles = await filledKindFiles(freshDescriptions(output), targets, kinds);
  const changed = filledFiles.filter(({ filled }) => filled > 0);
  const committedFile = await committedBacklog(targets);
  const { backlog } = committedFile;
  const gaps = withDescriptionGaps(backlog, output.backlog, kinds);
  const backlogChanged = JSON.stringify(gaps) !== JSON.stringify(backlog);
  const backlogWrites = backlogChanged ? [backlogWrite(targets.pack, committedFile, gaps)] : [];
  const kindWrites = changed.map(({ file, entries }): PackWrite => ({ path: file, json: entries }));
  const written = await writeAll([], [...kindWrites, ...backlogWrites]);

  return { written, filled: changed.reduce((total, { filled }) => total + filled, 0) };
}

/** The files `appendLegacy` wrote, and how many entries it added or found already committed. */
export interface AppendedOutput {
  readonly written: ReadonlyArray<string>;
  readonly added: number;
  readonly present: number;
}

/** A kind file with the legacy entries added to it. */
interface KindFile extends PackWrite {
  readonly added: number;
}

export function bySlug(left: { readonly slug: string }, right: { readonly slug: string }): number {
  return left.slug.localeCompare(right.slug);
}

/**
 * Adds the legacy entries a `--replaced-legacy` run selected to the target pack's kind files (ADR-0077), creating a
 * file for a kind the pack lacks. An entry the pack already holds is kept as committed; nothing else in the pack
 * changes, and the files are printed in the canonical layout. The pack's backlog is left alone.
 */
export async function appendLegacy(
  entries: ReadonlyArray<ContentEntry>,
  targets: PackTargets,
): Promise<AppendedOutput> {
  const own = entries.filter(({ pack }) => pack === targets.pack);
  const kinds = [...new Set(own.map(({ kind }) => kind))];
  const directory = path.posix.join(PACKS_DIRECTORY, targets.pack);

  const writes = await Promise.all(
    kinds.map(async (kind): Promise<KindFile> => {
      const file = path.posix.join(directory, `${kind}.json`);
      const source = Bun.file(path.join(ROOT, file));
      const exists = await source.exists();
      const committed: ReadonlyArray<ContentEntry> = exists ? ContentEntryFile.parse(await source.json()) : [];
      const have = new Set(committed.map(({ slug }) => slug));
      const fresh = own.filter((entry) => entry.kind === kind && !have.has(entry.slug));

      return { path: file, json: [...committed, ...fresh].toSorted(bySlug), added: fresh.length };
    }),
  );

  const changed = writes.filter(({ added }) => added > 0);

  const written = await writeAll(
    [],
    changed.map(({ path: file, json }) => ({ path: file, json })),
  );

  const added = changed.reduce((sum, { added: count }) => sum + count, 0);

  return { written, added, present: own.length - added };
}

/** The files `appendCreatures` wrote, and how many creatures it added or found already committed. */
export interface CreaturesOutput {
  readonly written: ReadonlyArray<string>;
  readonly added: number;
  readonly present: number;
}

/** The creatures committed in `file`, none when the pack has no such file. */
async function committedCreatures(file: string): Promise<ReadonlyArray<ContentEntry>> {
  const source = Bun.file(path.join(ROOT, file));
  const exists = await source.exists();

  return exists ? ContentEntryFile.parse(await source.json()) : [];
}

/**
 * Adds the creatures a `--creatures` run translated to the target pack's `creature.json`, creating it when the pack has
 * none, and their backlog items to the pack's backlog. A committed creature is kept as it is; nothing else in the pack
 * or its backlog changes.
 */
export async function appendCreatures(output: PackOutput, targets: PackTargets): Promise<CreaturesOutput> {
  const fresh = creaturesOf(output.entries, targets.pack);
  const file = path.posix.join(PACKS_DIRECTORY, targets.pack, CREATURE_FILE);
  const committed = await committedCreatures(file);
  const { entries, added } = mergeCreatures(committed, fresh);
  const backlogFile = await committedBacklog(targets);

  const backlog = withCreatureBacklog(backlogFile.backlog, output.backlog, {
    pack: targets.pack,
    committed: slugsOf(committed),
  });

  const backlogChanged = JSON.stringify(backlog) !== JSON.stringify(backlogFile.backlog);
  const entryWrites = added > 0 ? [{ path: file, json: entries }] : [];
  const backlogWrites = backlogChanged ? [backlogWrite(targets.pack, backlogFile, backlog)] : [];

  const written = await writeAll([], [...entryWrites, ...backlogWrites]);

  return { written, added, present: fresh.length - added };
}
