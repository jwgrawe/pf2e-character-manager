import {
  ContentKind,
  ContentKindSchema,
  contentId,
  EntrySlug,
  NamespaceKindSchema,
  PackId,
  RollOptionNamespace,
} from '@pioneer/rules/core';
import type { JsonValue } from '@pioneer/rules/core';
import {
  ContentEntry,
  ContentRegistry,
  contentPackFromContents,
  packContentsFromFiles,
  rollOptionIssues,
  RuleElementKey,
} from '@pioneer/rules/rule-elements';
import type { ContentPack, PackContents } from '@pioneer/rules/rule-elements';
import { UserId } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { describeIssue, describeMessage } from './describe-issue';
import { richTextOf } from './rich-text-source';
import { expandRule } from './rule-sugar';

/** One source file as read: its name (`feat.yaml`), which names the kind of its entries, and its parsed content. */
export interface HomebrewSourceFile {
  readonly name: string;
  readonly content: JsonValue;
}

/** A homebrew pack's sources: the manifest (`pack.yaml`) and the files of entries. */
export interface HomebrewSource {
  readonly manifest: HomebrewSourceFile;
  readonly files: ReadonlyArray<HomebrewSourceFile>;
}

/** Something the author must fix: where (file, entry, path inside it) and what, in English. */
export interface HomebrewProblem {
  readonly file: string;
  /** The entry's name, when the problem is in one. */
  readonly entry?: string | undefined;
  /** Dotted path inside the entry or manifest: `rules.2.predicate`; empty for the whole of it. */
  readonly path: string;
  readonly message: string;
}

/** The compiled pack: the files the pack format stores, checked, and the `ContentPack` they make. */
export interface CompiledHomebrew {
  readonly ok: true;
  /** `pack.json` and one `<kind>.json` per kind, as `content/packs/<pack>/` holds them. */
  readonly files: Readonly<Record<string, JsonValue>>;
  readonly contents: PackContents;
  readonly pack: ContentPack;
}

export type CompileResult = CompiledHomebrew | { readonly ok: false; readonly problems: ReadonlyArray<HomebrewProblem> };

/** Who wrote the pack when the manifest names nobody: the local user of a desktop install. */
export const LOCAL_AUTHOR = UserId.parse('00000000-0000-4000-8000-000000000000');

/** The manifest an author writes: the pack's id and title; publisher, author, licence and namespaces are optional. */
const HomebrewManifest = z.strictObject({
  id: z.string(),
  title: z.string().min(1),
  publisher: z.string().min(1).default('Homebrew'),
  author: z.string().optional(),
  license: z.literal('homebrew').default('homebrew'),
  /** Extra roll option namespaces and how they read when missing; rarely needed (modes need none). */
  namespaces: z.record(z.string(), NamespaceKindSchema).optional(),
});

/** One entry as an author writes it: a name at least; everything else has a default, or comes from what it clones. */
const EntrySource = z.looseObject({
  name: z.string().min(1),
  kind: z.string().optional(),
  slug: z.string().optional(),
  clone: z.string().optional(),
  set: z.record(z.string(), z.json()).optional(),
  description: z.union([z.string(), z.array(z.json())]).optional(),
  rules: z.array(z.json()).optional(),
});

type EntrySource = z.infer<typeof EntrySource>;

/** Fields of a source entry the compiler reads itself and never copies into the stored entry. */
const SOURCE_ONLY = new Set(['kind', 'slug', 'clone', 'set', 'description', 'rules']);

/** Fields of a cloned entry that belong to the original, not the copy. */
const ORIGINAL_ONLY = new Set(['id', 'pack', 'slug', 'sources', 'externalIds', 'supersedes', 'license']);

/** Kinds whose rule elements the build reads, so a `ListSpells` on them adds to a spell list (F1). */
const BUILD_KINDS: ReadonlySet<string> = new Set([
  ContentKind.Ancestry,
  ContentKind.AncestryFeature,
  ContentKind.Archetype,
  ContentKind.Background,
  ContentKind.Class,
  ContentKind.ClassFeature,
  ContentKind.Deity,
  ContentKind.Feat,
  ContentKind.Heritage,
]);

const REF_PREFIX = '@ref ';

/** An entry's slug from its name: `Spark of the First World` is `spark-of-the-first-world`. */
export function slugOfName(name: string): string {
  return name
    .normalize('NFKD')
    .replaceAll(/\p{M}/gu, '')
    .toLowerCase()
    .replaceAll(/[^a-z\d]+/gu, '-')
    .replaceAll(/^-+|-+$/gu, '');
}

/** The kind a source file's name gives its entries: `feat.yaml` and `feats.json` hold feats. */
function kindOfFile(file: string): string | undefined {
  const stem = file.replace(/\.[^.]+$/u, '');
  const kinds: ReadonlyArray<string> = Object.values(ContentKind);

  return [stem, stem.replace(/s$/u, '')].find((candidate) => kinds.includes(candidate));
}

function isObject(value: JsonValue | undefined): value is { readonly [key: string]: JsonValue } {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The entries a file holds: a list, or an object with `entries`. */
function entriesOf(content: JsonValue): ReadonlyArray<JsonValue> | undefined {
  if (Array.isArray(content)) {
    return content;
  }

  return isObject(content) && Array.isArray(content['entries']) ? content['entries'] : undefined;
}

/** Every entry the base content has, by `<pack>/<slug>`, with the entry itself where the registry keeps it whole. */
function baseIndex(base: ContentRegistry): ReadonlyMap<string, ContentEntry | true> {
  const index = new Map<string, ContentEntry | true>();

  for (const pack of base.packs) {
    for (const { slug } of [...pack.ancestries, ...pack.creatures, ...pack.statistics, ...pack.variantRules]) {
      index.set(`${pack.id}/${slug}`, true);
    }

    for (const entry of pack.otherEntries) {
      index.set(`${pack.id}/${entry.slug}`, entry);
    }
  }

  return index;
}

/** A source entry placed: its file and position, kind and slug, ready to compile. */
interface Placed {
  readonly file: string;
  readonly source: EntrySource;
  readonly kind: string;
  readonly slug: string;
}

/** Collects problems against one file and entry. */
class Problems {
  public readonly list: Array<HomebrewProblem> = [];

  public add(file: string, entry: string | undefined, path: ReadonlyArray<string | number>, message: string): void {
    this.list.push({ file, entry, path: path.join('.'), message });
  }
}

/** Reads the manifest, or reports why it can't be read. */
function readManifest(file: HomebrewSourceFile, problems: Problems): z.infer<typeof HomebrewManifest> | undefined {
  const parsed = HomebrewManifest.safeParse(file.content);

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      problems.add(file.name, undefined, issue.path.map(String), describeIssue(issue));
    }

    return undefined;
  }

  const { id, author, namespaces = {} } = parsed.data;

  if (!PackId.safeParse(id).success) {
    problems.add(file.name, undefined, ['id'], `"${id}" is not a pack id: lowercase words joined by hyphens`);
  }

  if (author !== undefined && !UserId.safeParse(author).success) {
    problems.add(file.name, undefined, ['author'], `"${author}" is not a user id (a UUID); leave it out for the local user`);
  }

  for (const namespace of Object.keys(namespaces)) {
    if (!RollOptionNamespace.safeParse(namespace).success) {
      problems.add(file.name, undefined, ['namespaces', namespace], 'is not a roll option namespace');
    }
  }

  return parsed.data;
}

/** Places each entry of each file: its kind (written, from its slug, or from the file name) and slug. */
function placeEntries(files: ReadonlyArray<HomebrewSourceFile>, problems: Problems): Array<Placed> {
  const placed: Array<Placed> = [];

  for (const file of files) {
    const entries = entriesOf(file.content);

    if (entries === undefined) {
      problems.add(file.name, undefined, [], 'a source file holds a list of entries (or an object with "entries")');
      continue;
    }

    for (const [index, raw] of entries.entries()) {
      const parsed = EntrySource.safeParse(raw);

      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          problems.add(file.name, `#${index + 1}`, issue.path.map(String), describeIssue(issue));
        }

        continue;
      }

      const source = parsed.data;
      const [slugKind, slugName] = source.slug?.includes(':') === true ? source.slug.split(':', 2) : [undefined, source.slug];
      const kind = source.kind ?? slugKind ?? kindOfFile(file.name);

      if (kind === undefined || !ContentKindSchema.safeParse(kind).success) {
        const named = kind === undefined ? 'no kind' : `kind "${kind}", which is not a kind of content`;
        problems.add(file.name, source.name, ['kind'], `has ${named}: name the file after a kind (feat.yaml) or set "kind"`);
        continue;
      }

      const slug = `${kind}:${slugName ?? slugOfName(source.name)}`;

      if (!EntrySlug.safeParse(slug).success) {
        problems.add(file.name, source.name, ['slug'], `"${slug}" is not a slug: lowercase words joined by hyphens`);
        continue;
      }

      placed.push({ file: file.name, source, kind, slug });
    }
  }

  return placed;
}

/** Sets `value` at the dotted `path` of `target`, which must lead to an existing object or list. */
function setPath(target: Record<string, unknown>, path: string, value: JsonValue): string | undefined {
  const keys = path.split('.');
  const last = keys.pop();
  let node: unknown = target;

  for (const key of keys) {
    const next: unknown = typeof node === 'object' && node !== null ? (node as Record<string, unknown>)[key] : undefined;

    if (typeof next !== 'object' || next === null) {
      return `"${path}" leads nowhere: the copy has no "${key}" there`;
    }

    node = next;
  }

  if (last === undefined || typeof node !== 'object' || node === null) {
    return `"${path}" is not a path`;
  }

  (node as Record<string, unknown>)[last] = value;

  return undefined;
}

/** What compiling one entry reads besides the entry: the pack, author, own slugs and the base content. */
interface EntryContext {
  readonly pack: PackId;
  readonly author: UserId;
  readonly own: ReadonlySet<string>;
  readonly base: ReadonlyMap<string, ContentEntry | true>;
  readonly problems: Problems;
}

/** The id a reference names (`player-core/spell:fireball`, or `spell:breathe-frost` in this pack), if it names one. */
function resolveReference(reference: string, { pack, own, base }: EntryContext): string | undefined {
  const [first, second] = reference.split('/', 2);
  const [packId, slug] = second === undefined ? [pack, first] : [first, second];

  if (slug === undefined || !EntrySlug.safeParse(slug).success || !PackId.safeParse(packId).success) {
    return undefined;
  }

  const exists = packId === pack ? own.has(slug) : base.has(`${packId}/${slug}`);

  return exists ? contentId(PackId.parse(packId), EntrySlug.parse(slug)) : undefined;
}

/** `value` with each `@ref <reference>` string replaced by the id it names; one naming nothing is reported. */
function resolveRefs(
  value: JsonValue,
  context: EntryContext,
  where: { readonly file: string; readonly entry: string; readonly path: ReadonlyArray<string | number> },
): JsonValue {
  if (typeof value === 'string' && value.startsWith(REF_PREFIX)) {
    const reference = value.slice(REF_PREFIX.length).trim();
    const id = resolveReference(reference, context);

    if (id === undefined) {
      context.problems.add(where.file, where.entry, where.path, `"${reference}" names no entry ${hint(reference)}`);
    }

    return id ?? value;
  }

  if (Array.isArray(value)) {
    return value.map((item, index) => resolveRefs(item, context, { ...where, path: [...where.path, index] }));
  }

  if (isObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, resolveRefs(child, context, { ...where, path: [...where.path, key] })]),
    );
  }

  return value;
}

/** How to fix a reference that names nothing. */
function hint(reference: string): string {
  return reference.includes('/')
    ? '(write <pack>/<kind>:<slug>, and load that pack)'
    : 'in this pack (write <kind>:<slug>, or <pack>/<kind>:<slug> for another pack)';
}

/** The stored JSON of the entry `reference` names in the base content, to copy; undefined when there is none. */
function cloneSource(reference: string, context: EntryContext): Record<string, unknown> | undefined {
  const found = context.base.get(reference);

  if (found === undefined || found === true) {
    return undefined;
  }

  const stored = JSON.parse(JSON.stringify(z.encode(ContentEntry, found))) as Record<string, unknown>;

  return Object.fromEntries(Object.entries(stored).filter(([key]) => !ORIGINAL_ONLY.has(key)));
}

/** The pack-format entry `placed` compiles to, unchecked; problems go to the context. */
function compileEntry({ file, source, kind, slug }: Placed, context: EntryContext): JsonValue {
  const { pack, author, problems } = context;
  const where = { file, entry: source.name };
  const cloned = source.clone === undefined ? {} : cloneSource(source.clone, context);

  if (cloned === undefined) {
    problems.add(file, source.name, ['clone'], `"${source.clone}" names no entry to copy ${hint(source.clone ?? '')}`);
  }

  const own = Object.fromEntries(Object.entries(source).filter(([key]) => !SOURCE_ONLY.has(key)));
  const entry: Record<string, unknown> = { rarity: 'common', traits: [], ...cloned, ...own };

  for (const [path, value] of Object.entries(source.set ?? {})) {
    const problem = setPath(entry, path, value);

    if (problem !== undefined) {
      problems.add(file, source.name, ['set', path], problem);
    }
  }

  const rules = (source.rules ?? (Array.isArray(entry['rules']) ? (entry['rules'] as Array<JsonValue>) : [])).map(
    (rule, index) => {
      const { element, problems: found } = expandRule(rule);

      for (const problem of found) {
        problems.add(file, source.name, ['rules', index, ...problem.path], problem.message);
      }

      return resolveRefs(element, context, { ...where, path: ['rules', index] });
    },
  );

  const description = descriptionOf(source, entry, context, where);
  const data =
    entry['data'] === undefined
      ? undefined
      : resolveRefs(entry['data'] as JsonValue, context, { ...where, path: ['data'] });

  return JSON.parse(
    JSON.stringify({
      id: contentId(pack, EntrySlug.parse(slug)),
      pack,
      kind,
      slug,
      name: source.name,
      ...entry,
      description,
      rules,
      ...(data === undefined ? {} : { data }),
      sources: [{ kind: 'homebrew', author, pack }],
    }),
  ) as JsonValue;
}

/** The entry's rich text: its own description compiled, else the one it copied, else none. */
function descriptionOf(
  source: EntrySource,
  entry: Record<string, unknown>,
  context: EntryContext,
  where: { readonly file: string; readonly entry: string },
): JsonValue {
  const written = source.description;

  if (typeof written === 'string') {
    const { richText, unresolved } = richTextOf(written, (reference) => resolveReference(reference, context));

    for (const reference of unresolved) {
      context.problems.add(where.file, where.entry, ['description'], `[[${reference}]] names no entry ${hint(reference)}`);
    }

    return richText;
  }

  return (written ?? (entry['description'] as JsonValue | undefined) ?? []) as JsonValue;
}

/** Problems the checked pack has as content: rule elements that would do nothing, options nothing can set. */
function contentProblems(
  pack: ContentPack,
  base: ContentRegistry,
  placed: ReadonlyArray<Placed>,
  manifestFile: string,
): Array<HomebrewProblem> {
  const fileOf = new Map(placed.map(({ slug, file }) => [slug, file]));
  const problems: Array<HomebrewProblem> = [];

  for (const entry of pack.otherEntries) {
    for (const [index, rule] of entry.rules.entries()) {
      if (rule.key === RuleElementKey.ListSpells && !BUILD_KINDS.has(entry.kind)) {
        problems.push({
          file: fileOf.get(entry.slug) ?? '',
          entry: entry.name,
          path: `rules.${index}`,
          message:
            'ListSpells is read from the build (feats, features, ancestries, heritages, backgrounds, classes, ' +
            `archetypes, deities); on a ${entry.kind} it would add nothing`,
        });
      }
    }
  }

  const names = new Map(pack.otherEntries.map((entry) => [entry.slug, entry.name]));

  for (const issue of rollOptionIssues(pack, [...base.packs, pack])) {
    problems.push({
      file: fileOf.get(issue.entry) ?? '',
      entry: names.get(issue.entry) ?? issue.entry,
      path: issue.path.join('.'),
      message: describeMessage(issue.message),
    });
  }

  const known = base.rollOptionNamespaces();

  for (const [namespace, kind] of Object.entries(pack.rollOptionNamespaces)) {
    const existing = known.get(RollOptionNamespace.parse(namespace));

    if (existing !== undefined && existing !== kind) {
      problems.push({
        file: manifestFile,
        path: `namespaces.${namespace}`,
        message: `"${namespace}" is ${existing} in the content already loaded; a pack may not read it as ${kind}`,
      });
    }
  }

  return problems;
}

/**
 * Compiles a homebrew pack's sources to the pack format (F3; docs/homebrew-format.md): ids from the pack and slugs,
 * slugs from names, the homebrew source and licence, rich text from Markdown-like descriptions, `@ref` and `[[...]]`
 * references to ids, rule shorthands to rule elements, predicates to tables, and `clone` + `set` to an edited copy of
 * an entry of `base`. Then it checks the result the way the app loads a pack (`packContentsFromFiles`), and as content
 * (`rollOptionIssues`, `ListSpells` placement, namespace conflicts with `base`). Every problem is reported, with the
 * file, the entry and the path; nothing is dropped. `base` is the content references and clones may name (the
 * official packs loaded); entries of the pack itself are always in reach.
 */
export function compileHomebrew(source: HomebrewSource, base: ContentRegistry = new ContentRegistry()): CompileResult {
  const problems = new Problems();
  const manifest = readManifest(source.manifest, problems);
  const placed = placeEntries(source.files, problems);

  const seen = new Map<string, string>();

  for (const { slug, file, source: entry } of placed) {
    const earlier = seen.get(slug);

    if (earlier !== undefined) {
      problems.add(file, entry.name, ['slug'], `"${slug}" is already the slug of an entry in ${earlier}; give one a "slug"`);
    }

    seen.set(slug, file);
  }

  if (manifest === undefined || problems.list.length > 0) {
    return { ok: false, problems: problems.list };
  }

  const pack = PackId.parse(manifest.id);

  const context: EntryContext = {
    pack,
    author: UserId.parse(manifest.author ?? LOCAL_AUTHOR),
    own: new Set(placed.map(({ slug }) => slug)),
    base: baseIndex(base),
    problems,
  };

  const compiled = placed.map((each) => {
    const before = problems.list.length;
    const json = compileEntry(each, context);

    return { placed: each, json, clean: problems.list.length === before };
  });

  // An entry whose refs or shorthands were already reported is not checked again: the schema would only repeat them.
  for (const { placed: each, json } of compiled.filter(({ clean }) => clean)) {
    const checked = ContentEntry.safeParse(json);

    if (!checked.success) {
      for (const issue of checked.error.issues) {
        problems.add(each.file, each.source.name, issue.path.map(String), describeIssue(issue));
      }
    }
  }

  if (problems.list.length > 0) {
    return { ok: false, problems: problems.list };
  }

  const { namespaces, author: _author, ...rest } = manifest;
  const declared = namespaces === undefined ? {} : { rollOptionNamespaces: namespaces };
  const packFile: JsonValue = JSON.parse(JSON.stringify({ ...rest, ...declared }));
  const files: Record<string, JsonValue> = { 'pack.json': packFile };

  for (const { placed: each, json } of compiled) {
    const name = `${each.kind}.json`;
    const list = files[name];
    files[name] = Array.isArray(list) ? [...list, json] : [json];
  }

  const kindFiles = Object.entries(files)
    .filter(([name]) => name !== 'pack.json')
    .map(([, value]) => value);
  const contents = packContentsFromFiles(packFile, kindFiles);
  const contentPack = contentPackFromContents(contents);
  const found = contentProblems(contentPack, base, placed, source.manifest.name);

  return found.length > 0 ? { ok: false, problems: found } : { ok: true, files, contents, pack: contentPack };
}

/** A problem as one line: `feat.yaml › Frostbreath Lineage › rules.0.spells.0: "..." names no entry`. */
export function formatProblem({ file, entry, path, message }: HomebrewProblem): string {
  return [file, entry, path].filter((part) => part !== undefined && part !== '').join(' › ') + `: ${message}`;
}
