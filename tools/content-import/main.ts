// oxlint-disable max-lines -- the one import script: its report formatters sit beside the run they report on
/**
 * One-off Foundry import (ADR-0031, content-model.md "Foundry import"): `just content-import --pack <pack>
 * --book <book>... [--dry-run]`. Downloads the pack's pinned foundryvtt/pf2e release into a gitignored cache, checks
 * its SHA-256, reads the item packs, journals and config vocabularies, selects entries, translates them, validates
 * the result (`packOutput`), carries over the page numbers and AoN links of the entries it replaces
 * (`carrySources`), and reports what the import brings in, what it could not translate and its coverage. Without
 * `--dry-run` it then writes the pack, the vocabulary it adds to `core-rules` and the backlog (`write-output.ts`), and
 * names the files to register in the catalog.
 */
import { mkdir, rename } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';

import {
  archiveUrl,
  BacklogItemType,
  carrySources,
  creatureCoverage,
  creatureEntry,
  dryRunReport,
  FOUNDRY_BOOK_TITLES,
  importCoverage,
  ImportFile,
  kindDataReport,
  packOutput,
  placeMisfiled,
  readFoundryRelease,
  RELEASE_FILES,
  selectCreatures,
  selectEntries,
  selectReplacedLegacy,
  sha256,
  SkipReason,
  translateImport,
  translationReport,
  withLegacyLinks,
} from '@pioneer/interop/foundry';
import type {
  BacklogItem,
  DryRunReport,
  EnvelopeTranslation,
  FoundryReleaseTag,
  ImportPin,
  ImportTranslation,
  KeyCount,
  KindCount,
  KnownEntry,
  Selection,
  Sha256,
} from '@pioneer/interop/foundry';
import { bookRegistry } from '@pioneer/rules/catalog';
import { officialPacks } from '@pioneer/rules/catalog/official-packs';
import { BookId, PackId, Trait } from '@pioneer/rules/sdk';

import { appendEntries } from './append-entries-write.ts';
import { DESCRIBED_KINDS } from './apply-descriptions.ts';
import { applyEnrichers } from './apply-enrichers-write.ts';
import { applyGaps } from './apply-gaps-write.ts';
import { CLEARABLE_GAPS } from './apply-gaps.ts';
import { applyReferences } from './apply-references-write.ts';
import { REFERENCE_FIELDS } from './apply-references.ts';
import { formatCoverage, formatCreatureCoverage } from './coverage-table.ts';
import { formatCreatures } from './creature-report.ts';
import { loadFoundryConfig } from './foundry-config-loader';
import type { PackTargets } from './pack-writes.ts';
import { loadReplacedLegacy } from './replaced-legacy-loader.ts';
import {
  appendCreatures,
  appendLegacy,
  applyDescriptions,
  applyOutcomes,
  applyRules,
  committedEntries,
  previousImport,
} from './write-output.ts';

const ROOT = path.resolve(import.meta.dir, '../..');
const CACHE = path.join(ROOT, '.data/foundry');
const POLYMORPH = Trait.parse('polymorph');
const UNREADABLE_SHOWN = 20;
const FAILURES_SHOWN = 20;
const KEYS_SHOWN = 15;

/** Where vocabulary entries (traits, senses, damage types) go, beside the hand-authored rules core entries. */
const VOCABULARY_PACK = PackId.parse('core-rules');
const FOUNDRY_TITLED: ReadonlySet<BookId> = new Set(FOUNDRY_BOOK_TITLES.values());

interface Options {
  readonly pack: PackId;
  readonly books: ReadonlySet<BookId>;
  readonly dryRun: boolean;
  /** Whether to also take the pre-remaster entries a remaster entry replaces, from the legacy books (ADR-0077). */
  readonly replacedLegacy: boolean;
  /** Whether to add the target books' creatures to a committed pack, as `creature` entries (ADR-0031). */
  readonly creatures: boolean;
  /** Whether to add the entries the backlog lists as left out, which a translator change now imports (`append-entries.ts`). */
  readonly appendEntries: boolean;
  /** The rule element keys whose rules the translators now cover, which are taken into the committed pack (`apply-rules.ts`). */
  readonly applyRules: ReadonlySet<string>;
  /** Whether to lay the import's check outcomes on the committed descriptions (`apply-outcomes.ts`). */
  readonly applyOutcomes: boolean;
  /** Whether to put the import's enrichers into the committed descriptions and swap their backlog gaps (`apply-enrichers.ts`). */
  readonly applyEnrichers: boolean;
  /** The vocabulary kinds whose empty committed descriptions the import now fills (`apply-descriptions.ts`). */
  readonly applyDescriptions: ReadonlySet<string>;
  /** The data fields whose unresolved references the import now resolves, taken into the committed entries (`apply-references.ts`). */
  readonly applyReferences: ReadonlySet<string>;
  /** The backlog gap types (`markup`, `text`) the import no longer reports, cleared from the backlog (`apply-gaps.ts`). */
  readonly applyGaps: ReadonlySet<string>;
}

/** The keys of `--apply-rules`; a run that writes names some, as a committed pack is never replaced. */
function ruleKeys(argument: string | undefined, writesElsewhere: boolean): ReadonlySet<string> {
  const keys = (argument ?? '').split(',').filter((key) => key !== '');

  if (keys.length === 0 && !writesElsewhere) {
    throw new Error(
      'Name the rule element keys to take with --apply-rules <Key>[,<Key>...], or use --apply-outcomes; a committed pack is never replaced',
    );
  }

  return new Set(keys);
}

/** The kinds of `--apply-descriptions`, each one the import describes from Foundry's config. */
function describedKinds(argument: string | undefined): ReadonlySet<string> {
  const kinds = (argument ?? '').split(',').filter((kind) => kind !== '');
  const unknown = kinds.filter((kind) => !DESCRIBED_KINDS.has(kind));

  if (unknown.length > 0) {
    throw new Error(`--apply-descriptions takes ${[...DESCRIBED_KINDS].join(', ')}, not ${unknown.join(', ')}`);
  }

  return new Set(kinds);
}

/** The gap types of `--apply-gaps`. */
function gapTypes(argument: string | undefined): ReadonlySet<string> {
  const types = (argument ?? '').split(',').filter((type) => type !== '');
  const unknown = types.filter((type) => !CLEARABLE_GAPS.has(type));

  if (unknown.length > 0) {
    throw new Error(`--apply-gaps takes ${[...CLEARABLE_GAPS].join(', ')}, not ${unknown.join(', ')}`);
  }

  return new Set(types);
}

/** The fields of `--apply-references`, each one a reference the import resolves. */
function referenceFields(argument: string | undefined): ReadonlySet<string> {
  const fields = (argument ?? '').split(',').filter((field) => field !== '');
  const unknown = fields.filter((field) => !REFERENCE_FIELDS.has(field));

  if (unknown.length > 0) {
    throw new Error(`--apply-references takes ${[...REFERENCE_FIELDS].join(', ')}, not ${unknown.join(', ')}`);
  }

  return new Set(fields);
}

/** The write modes are separate runs: the one that runs would hide the others. */
function rejectMixedModes(requested: ReadonlyArray<boolean>): void {
  if (requested.filter(Boolean).length > 1) {
    throw new Error(
      '--creatures, --replaced-legacy, --append-entries, --apply-outcomes, --apply-enrichers, --apply-descriptions, --apply-references and --apply-gaps are separate runs',
    );
  }
}

const FLAGS = {
  pack: { type: 'string' },
  book: { type: 'string', multiple: true },
  'dry-run': { type: 'boolean', default: false },
  'replaced-legacy': { type: 'boolean', default: false },
  creatures: { type: 'boolean', default: false },
  'append-entries': { type: 'boolean', default: false },
  'apply-rules': { type: 'string' },
  'apply-outcomes': { type: 'boolean', default: false },
  'apply-enrichers': { type: 'boolean', default: false },
  'apply-descriptions': { type: 'string' },
  'apply-references': { type: 'string' },
  'apply-gaps': { type: 'string' },
} as const;

function options(): Options {
  const { values } = parseArgs({ options: FLAGS });

  const books = (values.book ?? []).map((book) => BookId.parse(book));

  for (const book of books) {
    if (bookRegistry.book(book) === undefined) {
      throw new Error(`${book} is not in the book registry`);
    }

    if (!FOUNDRY_TITLED.has(book)) {
      throw new Error(`${book} has no Foundry publication title in FOUNDRY_BOOK_TITLES`);
    }
  }

  if (books.length === 0) {
    throw new Error('Name at least one target book with --book');
  }

  rejectMixedModes([
    values.creatures,
    values['append-entries'],
    values['replaced-legacy'],
    values['apply-outcomes'],
    values['apply-enrichers'],
    values['apply-descriptions'] !== undefined,
    values['apply-references'] !== undefined,
    values['apply-gaps'] !== undefined,
  ]);

  return {
    pack: PackId.parse(values.pack),
    books: new Set(books),
    dryRun: values['dry-run'],
    replacedLegacy: values['replaced-legacy'],
    creatures: values.creatures,
    appendEntries: values['append-entries'],
    applyRules: ruleKeys(
      values['apply-rules'],
      values['dry-run'] ||
        values['apply-outcomes'] ||
        values['apply-enrichers'] ||
        values['replaced-legacy'] ||
        values.creatures ||
        values['append-entries'] ||
        values['apply-descriptions'] !== undefined ||
        values['apply-references'] !== undefined ||
        values['apply-gaps'] !== undefined,
    ),
    applyOutcomes: values['apply-outcomes'],
    applyEnrichers: values['apply-enrichers'],
    applyDescriptions: describedKinds(values['apply-descriptions']),
    applyReferences: referenceFields(values['apply-references']),
    applyGaps: gapTypes(values['apply-gaps']),
  };
}

/** The pin of the release a run reads its documents from, and the pin whose release gives its config. */
interface Pins {
  readonly documents: ImportPin;
  readonly config: ImportPin;
}

async function readPins(pack: PackId, legacy: boolean): Promise<Pins> {
  const file = Bun.file(path.join(ROOT, 'content/import', `${pack}.json`));
  const pinned = await file.exists();

  if (!pinned) {
    throw new Error(`content/import/${pack}.json is missing; commit the pack's pin first (ADR-0031)`);
  }

  const { pin, legacyPin } = ImportFile.parse(await file.json());

  if (!legacy) {
    return { documents: pin, config: pin };
  }

  if (legacyPin === undefined) {
    throw new Error(`content/import/${pack}.json has no legacyPin; commit the legacy release's pin first (ADR-0077)`);
  }

  // The pre-remaster release's config modules need runtime helpers the loader lacks, so the pack's own release gives them.
  return { documents: legacyPin, config: pin };
}

async function verified(
  bytes: Uint8Array<ArrayBuffer>,
  expected: Sha256,
  what: string,
): Promise<Uint8Array<ArrayBuffer>> {
  const actual = await sha256(bytes);

  if (actual !== expected) {
    throw new Error(`${what} has SHA-256 ${actual}, the pin says ${expected}`);
  }

  return bytes;
}

async function download(tag: FoundryReleaseTag, expected: Sha256, cachePath: string): Promise<Uint8Array<ArrayBuffer>> {
  console.log(`Downloading ${archiveUrl(tag)}`);
  const response = await fetch(archiveUrl(tag));

  if (!response.ok) {
    throw new Error(`Download of ${tag} failed: ${response.status} ${response.statusText}`);
  }

  const bytes = await verified(new Uint8Array(await response.arrayBuffer()), expected, `${tag} (not cached)`);
  await mkdir(CACHE, { recursive: true });
  // Written aside and renamed, so an interrupted run never leaves a partial archive in the cache.
  await Bun.write(`${cachePath}.partial`, bytes);
  await rename(`${cachePath}.partial`, cachePath);

  return bytes;
}

/** The pinned archive, from the cache or downloaded into it; never returned unless its checksum matches the pin. */
async function archive({ tag, sha256: expected }: ImportPin): Promise<Uint8Array<ArrayBuffer>> {
  const cachePath = path.join(CACHE, `${tag}.tar.gz`);
  const cached = Bun.file(cachePath);
  const hit = await cached.exists();

  return hit
    ? verified(await cached.bytes(), expected, `${cachePath} (delete it to re-download)`)
    : download(tag, expected, cachePath);
}

async function archiveFiles(bytes: Uint8Array<ArrayBuffer>): Promise<ReadonlyMap<string, string>> {
  const members = await new Bun.Archive(bytes).files([...RELEASE_FILES]);
  const texts = await Promise.all([...members].map(async ([name, file]) => [name, await file.text()] as const));

  return new Map(texts);
}

function formatReport({ imported, skipped }: DryRunReport, { skipped: entries }: Selection): string {
  const total = imported.reduce((sum, { count }) => sum + count, 0);
  const skippedTotal = skipped.reduce((sum, { count }) => sum + count, 0);
  const unreadable = entries.filter(({ reason }) => reason === SkipReason.Unreadable);

  return [
    `Would import ${total}:`,
    ...imported.map(({ book, type, count }) => `  ${book}  ${type}  ${count}`),
    `Skipped ${skippedTotal}:`,
    ...skipped.map(({ reason, detail, count }) => `  ${reason}  ${detail === '' ? '-' : detail}  ${count}`),
    ...unreadable.slice(0, UNREADABLE_SHOWN).map(({ path: file, detail }) => `  unreadable ${file}: ${detail}`),
  ].join('\n');
}

function sumOf(counts: ReadonlyArray<KeyCount>): number {
  return counts.reduce((sum, { count }) => sum + count, 0);
}

function formatCounts(counts: ReadonlyArray<KeyCount>): Array<string> {
  const shown = counts.slice(0, KEYS_SHOWN).map(({ key, count }) => `  ${key === '' ? '-' : key}  ${count}`);
  const rest = counts.length - shown.length;

  return rest > 0 ? [...shown, `  … ${rest} more`] : shown;
}

function formatTranslation(translation: EnvelopeTranslation): string {
  const {
    entries,
    failures,
    untranslatedRules,
    droppedRules,
    unknownTraits,
    unknownMarkup,
    untranslatedEnrichers,
    droppedEnrichers,
    unresolvedText,
  } = translationReport(translation);

  return [
    `Translated ${entries} envelopes; ${sumOf(failures)} failed:`,
    ...formatCounts(failures),
    ...translation.failures
      .slice(0, FAILURES_SHOWN)
      .map(({ path: file, reason, detail }) => `  ${reason} ${file}: ${detail}`),
    `Untranslated rule elements ${sumOf(untranslatedRules)}, by key:`,
    ...formatCounts(untranslatedRules),
    `Rule elements dropped on purpose ${sumOf(droppedRules)}, by key and reason:`,
    ...formatCounts(droppedRules),
    `Traits outside Pioneer's vocabulary ${unknownTraits.length} (${sumOf(unknownTraits)} uses):`,
    ...formatCounts(unknownTraits),
    'Description markup kept as text only, by entries using it:',
    ...formatCounts(unknownMarkup),
    'Description enrichers kept as text or dropped, by entries using them:',
    ...formatCounts(untranslatedEnrichers),
    'Description enrichers and markup dropped on purpose, by entries using them and reason:',
    ...formatCounts(droppedEnrichers),
    `Lang keys left out of the text ${sumOf(unresolvedText)}, by reason and key:`,
    ...formatCounts(unresolvedText),
  ].join('\n');
}

/**
 * The entries of the official packs other than the one being imported, which the import replaces, less what its
 * earlier runs added to the vocabulary pack, which it replaces too.
 */
async function knownEntries(targets: PackTargets): Promise<ReadonlyArray<KnownEntry>> {
  const others = officialPacks.filter(({ id }) => id !== targets.pack);
  const packs = await Promise.all(others.map(async ({ load }) => load()));
  const replaced = await previousImport(targets);

  return packs.flatMap(({ entries }) =>
    entries.flatMap(({ id, pack: entryPack, kind, slug, externalIds }) => {
      const foundry = externalIds?.foundry;

      if (replaced.has(id)) {
        return [];
      }

      const known: KnownEntry = { id, pack: entryPack, kind, slug };

      return [foundry === undefined ? known : { ...known, foundry }];
    }),
  );
}

function formatLeftOut(backlog: ReadonlyArray<BacklogItem>): string {
  const leftOut = backlog.flatMap((item) =>
    item.type === BacklogItemType.Entry && item.leftOut !== undefined
      ? [{ key: `${item.leftOut.reason} ${item.pack}/${item.slug}`, detail: item.leftOut.detail }]
      : [],
  );

  return [
    `Left out of the pack ${leftOut.length}:`,
    ...leftOut.map(({ key, detail }) => `  ${key}${detail === '' ? '' : `: ${detail}`}`),
  ].join('\n');
}

function formatKinds(counts: ReadonlyArray<KindCount>): Array<string> {
  return counts.map(({ kind, count }) => `  ${kind}  ${count}`);
}

function formatKindData(translation: ImportTranslation): string {
  const { kindData, vocabulary, kindDataGaps, vocabularyGaps, dedicationLocks } = kindDataReport(translation);

  return [
    `Kind data built ${kindData.reduce((sum, { count }) => sum + count, 0)}:`,
    ...formatKinds(kindData),
    `Kind data gaps ${sumOf(kindDataGaps)}, by reason and field:`,
    ...formatCounts(kindDataGaps),
    `Vocabulary entries ${vocabulary.reduce((sum, { count }) => sum + count, 0)}:`,
    ...formatKinds(vocabulary),
    `Vocabulary gaps ${sumOf(vocabularyGaps)}, by kind and reason:`,
    ...formatCounts(vocabularyGaps),
    `Archetypes with a dedication lock of their own ${sumOf(dedicationLocks)}, by slug and lock:`,
    ...formatCounts(dedicationLocks),
  ].join('\n');
}

const {
  pack,
  books,
  dryRun,
  replacedLegacy,
  creatures: creaturesOnly,
  appendEntries: entriesOnly,
  applyRules: rulesOnly,
  applyOutcomes: outcomesOnly,
  applyEnrichers: enrichersOnly,
  applyDescriptions: describedOnly,
  applyReferences: referencesOnly,
  applyGaps: gapsOnly,
} = options();

const targets: PackTargets = { pack, vocabularyPack: VOCABULARY_PACK };
const pins = await readPins(pack, replacedLegacy);
const files = await archiveFiles(await archive(pins.config));
const documentFiles = pins.documents === pins.config ? files : await archiveFiles(await archive(pins.documents));
const release = readFoundryRelease(documentFiles);
const config = await loadFoundryConfig(files, path.join(CACHE, pins.config.tag));
const listed = replacedLegacy ? await loadReplacedLegacy() : undefined;

// `selectReplacedLegacy` places the entries itself; the links need the same placement.
const replaced = listed === undefined ? undefined : placeMisfiled(release, listed, bookRegistry.books);

const selection =
  listed === undefined
    ? selectEntries(release, books, bookRegistry.books)
    : selectReplacedLegacy(release, { targets: books, books: bookRegistry.books, replaced: listed });

console.log(`${pack} at ${pins.documents.tag}, books ${[...books].join(', ')}`);

console.log(formatReport(dryRunReport(selection), selection));

const creatures = selectCreatures(release, books, bookRegistry.books);

console.log(formatCreatures(creatures));

const known = await knownEntries(targets);
const committed = await committedEntries(targets);

const polymorph = committed.flatMap(({ kind, name, traits }) =>
  traits.includes(POLYMORPH) ? [{ type: kind, name }] : [],
);

const translation = translateImport([...selection.selected, ...creatures.selected.map((each) => creatureEntry(each))], {
  pack,
  vocabularyPack: VOCABULARY_PACK,
  books: [...books],
  config,
  lang: release.lang,
  known,
  documents: release.documents,
  journals: release.journals,
  polymorph,
});

console.log(formatTranslation(translation.envelopes));

console.log(formatKindData(translation));

const generated = packOutput(translation, { known });

// Page numbers and AoN links on the entries the import replaces carry over to the imported entry with the same slug.
const carried = carrySources(generated.entries, committed);
const output = { ...generated, entries: replaced === undefined ? carried : withLegacyLinks(carried, replaced) };

console.log(formatLeftOut(output.backlog));

console.log(formatCoverage(importCoverage(output.entries, output.backlog)));

console.log(formatCreatureCoverage(creatureCoverage(output.entries)));

if (!dryRun && outcomesOnly) {
  const { written, report } = await applyOutcomes(output, targets);
  console.log(
    [
      `Laid check outcomes on ${report.added} checks in ${report.changed} committed entries; wrote:`,
      ...written.map((file) => `  ${file}`),
      `Left alone: ${report.kept} basic or already filled, ${report.ambiguous} ambiguous checks.`,
      `Skipped ${report.handFixed.length} hand-fixed descriptions:`,
      ...report.handFixed.map((entry) => `  ${entry}`),
    ].join('\n'),
  );
} else if (!dryRun && enrichersOnly) {
  const { written, report, cleared } = await applyEnrichers(output, targets);
  console.log(
    [
      `Put the import's enrichers into ${report.changed.length} committed descriptions and cleared ${cleared} enricher gaps; wrote:`,
      ...written.map((file) => `  ${file}`),
      `Skipped ${report.handFixed.length} hand-fixed descriptions:`,
      ...report.handFixed.map((entry) => `  ${entry}`),
    ].join('\n'),
  );
} else if (!dryRun && describedOnly.size > 0) {
  const { written, filled } = await applyDescriptions(output, targets, describedOnly);
  console.log(
    [
      `Filled the empty ${[...describedOnly].join(', ')} descriptions of ${filled} committed entries; wrote:`,
      ...written.map((file) => `  ${file}`),
    ].join('\n'),
  );
} else if (!dryRun && referencesOnly.size > 0) {
  const { written, filled, added, unresolved } = await applyReferences(output, targets, referencesOnly);
  console.log(
    [
      `Took ${filled} ${[...referencesOnly].join(', ')} references into committed entries and added ${added} archetypes; wrote:`,
      ...written.map((file) => `  ${file}`),
      ...(unresolved.length > 0
        ? ['No archetype from a dedication in any pack for:', ...unresolved.map((slug) => `  ${slug}`)]
        : []),
    ].join('\n'),
  );
} else if (!dryRun && gapsOnly.size > 0) {
  const { written, cleared } = await applyGaps(output, targets, gapsOnly);
  console.log(
    [
      `Cleared ${cleared} ${[...gapsOnly].join(', ')} gaps the import no longer reports; wrote:`,
      ...written.map((file) => `  ${file}`),
    ].join('\n'),
  );
} else if (!dryRun && creaturesOnly) {
  const { written, added, present } = await appendCreatures(output, targets);
  console.log(
    [`Added ${added} creatures, ${present} already committed; wrote:`, ...written.map((file) => `  ${file}`)].join(
      '\n',
    ),
  );
} else if (!dryRun && entriesOnly) {
  const { written, added } = await appendEntries(output, targets);
  console.log(
    added === 0
      ? 'No left-out entry is importable yet; nothing written.'
      : [`Added ${added} left-out entries; wrote:`, ...written.map((file) => `  ${file}`)].join('\n'),
  );
} else if (!dryRun && replaced !== undefined) {
  const { written, added, present } = await appendLegacy(output.entries, targets);
  console.log(
    [`Added ${added} legacy entries, ${present} already committed; wrote:`, ...written.map((file) => `  ${file}`)].join(
      '\n',
    ),
  );
} else if (!dryRun) {
  const { written, applied } = await applyRules(output, targets, rulesOnly);
  console.log(
    [
      `Took the import's ${[...rulesOnly].join(', ')} rules into ${applied} committed entries; wrote:`,
      ...written.map((file) => `  ${file}`),
    ].join('\n'),
  );
}
