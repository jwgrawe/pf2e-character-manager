/**
 * Homebrew from the library's `homebrew/` folder, read in the engine worker. Two forms are accepted:
 *
 * - a **compiled pack**: `homebrew/<pack>.json`, `{ "pack": <manifest>, "entries": [...] }`, fully validated;
 * - a **source directory**: `homebrew/<pack>/pack.yaml` plus one YAML or JSON file per kind (docs/homebrew-format.md),
 *   compiled here with the homebrew compiler (F3) against the official packs it references.
 *
 * Every problem is reported with where it is (`homebrew/<dir>/<file> › <entry> › <path>`); a pack that fails is left
 * out and the others still load. Pure apart from the YAML parser: no I/O, the UI hands the file texts in.
 */
import { compileHomebrew, formatProblem } from '@pioneer/interop/homebrew';
import type { HomebrewSource, HomebrewSourceFile } from '@pioneer/interop/homebrew';
import type { JsonValue } from '@pioneer/rules/core';
import { contentPackFromContents, packContentsFromFiles } from '@pioneer/rules/rule-elements';
import type { ContentPack, ContentRegistry } from '@pioneer/rules/rule-elements';
import { parse as parseYaml } from 'yaml';
import * as z from 'zod';

/** A compiled pack file as the library holds it: `{ "pack": <manifest>, "entries": [...] }`. */
export const HomebrewPackFile = z.strictObject({
  pack: z.record(z.string(), z.json()),
  entries: z.array(z.json()).min(1),
});

/** One file of a homebrew source directory. */
export interface HomebrewSourceText {
  readonly name: string;
  readonly text: string;
}

/** What the library's `homebrew/` folder holds: compiled pack files and source directories. */
export type HomebrewItem =
  | { readonly kind: 'pack'; readonly fileName: string; readonly text: string }
  | { readonly kind: 'source'; readonly directory: string; readonly files: ReadonlyArray<HomebrewSourceText> };

/** A homebrew problem, located as precisely as the compiler can: file › entry › path. */
export interface HomebrewProblemView {
  /** `homebrew/our-campaign/feat.yaml` or `homebrew/pack.json`. */
  readonly file: string;
  readonly entry?: string;
  readonly path?: string;
  readonly message: string;
}

/** One homebrew pack as the library has it, loaded or not. */
export interface HomebrewPackStatus {
  /** Where it is in the library: `homebrew/<file>.json` or `homebrew/<dir>/`. */
  readonly location: string;
  readonly form: 'pack' | 'source';
  /** The pack id, when the manifest could be read. */
  readonly id: string | undefined;
  readonly title: string | undefined;
  readonly entries: number;
  /** Entry count per kind, for display. */
  readonly kinds: Readonly<Record<string, number>>;
  readonly ok: boolean;
  readonly problems: ReadonlyArray<HomebrewProblemView>;
}

export interface LoadedHomebrew {
  readonly packs: ReadonlyArray<ContentPack>;
  readonly statuses: ReadonlyArray<HomebrewPackStatus>;
}

const MANIFEST_NAMES = ['pack.yaml', 'pack.yml', 'pack.json'];
const SOURCE_EXTENSIONS = /\.(?:ya?ml|json)$/u;

function describe(error: unknown): string {
  if (error instanceof z.ZodError) {
    return error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`).join('; ');
  }

  return error instanceof Error ? error.message : String(error);
}

/** Parses one source file by its extension: YAML or JSON. Throws with the line for a syntax error. */
export function parseSourceText(name: string, text: string): JsonValue {
  if (name.endsWith('.json')) {
    return JSON.parse(text) as JsonValue;
  }

  // The `yaml` package gives plain data (scalars, lists, maps): JSON's model.
  return parseYaml(text, { prettyErrors: true }) as JsonValue;
}

/** The official pack ids a source names in references, clones and links (`player-core/spell:fireball`). */
export function sourceReferencedPacks(files: ReadonlyArray<HomebrewSourceText>): Array<string> {
  const named = new Set<string>();

  for (const { text } of files) {
    for (const match of text.matchAll(/(?:@ref\s+|\[\[|clone:\s*["']?|"clone"\s*:\s*")(?<pack>[a-z\d-]+)\//gu)) {
      named.add(match.groups?.['pack'] ?? '');
    }
  }

  named.delete('');

  return [...named];
}

function kindsOf(pack: ContentPack): Record<string, number> {
  const kinds: Record<string, number> = {};
  const count = (kind: string): void => {
    kinds[kind] = (kinds[kind] ?? 0) + 1;
  };

  pack.ancestries.forEach(() => count('ancestry'));
  pack.otherEntries.forEach((entry) => count(entry.kind));

  return kinds;
}

function entryCount(kinds: Readonly<Record<string, number>>): number {
  return Object.values(kinds).reduce((sum, count) => sum + count, 0);
}

/** A compiled pack file, fully validated. */
export function loadPackFile(fileName: string, text: string): { pack?: ContentPack; status: HomebrewPackStatus } {
  const location = `homebrew/${fileName}`;

  try {
    const file = HomebrewPackFile.parse(JSON.parse(text));
    const contents = packContentsFromFiles(file.pack as JsonValue, [file.entries as JsonValue]);

    if (contents.file.license !== 'homebrew') {
      throw new Error(`a pack in homebrew/ must have licence "homebrew", not "${contents.file.license}"`);
    }

    const pack = contentPackFromContents(contents);
    const kinds = kindsOf(pack);

    return {
      pack,
      status: {
        location,
        form: 'pack',
        id: String(pack.id),
        title: String(contents.file.title),
        entries: entryCount(kinds),
        kinds,
        ok: true,
        problems: [],
      },
    };
  } catch (error) {
    const manifest = (() => {
      try {
        return (JSON.parse(text) as { pack?: { id?: unknown; title?: unknown } }).pack;
      } catch {
        return undefined;
      }
    })();

    return {
      status: {
        location,
        form: 'pack',
        id: typeof manifest?.id === 'string' ? manifest.id : undefined,
        title: typeof manifest?.title === 'string' ? manifest.title : undefined,
        entries: 0,
        kinds: {},
        ok: false,
        problems: [{ file: location, message: describe(error) }],
      },
    };
  }
}

/** Reads and compiles one source directory against `base` (the official packs it may reference, and earlier homebrew). */
export function compileSourceDirectory(
  directory: string,
  files: ReadonlyArray<HomebrewSourceText>,
  base: ContentRegistry,
): { pack?: ContentPack; status: HomebrewPackStatus } {
  const location = `homebrew/${directory}/`;
  const problems: Array<HomebrewProblemView> = [];
  const parsed: Array<HomebrewSourceFile> = [];

  for (const file of files.filter(({ name }) => SOURCE_EXTENSIONS.test(name)).toSorted((a, b) => a.name.localeCompare(b.name))) {
    try {
      parsed.push({ name: file.name, content: parseSourceText(file.name, file.text) });
    } catch (error) {
      problems.push({ file: `${location}${file.name}`, message: `cannot be read: ${describe(error)}` });
    }
  }

  const manifest = parsed.find(({ name }) => MANIFEST_NAMES.includes(name));
  const content = manifest?.content;
  const manifestFields: Readonly<Record<string, unknown>> | undefined =
    content !== null && typeof content === 'object' && !Array.isArray(content) ? (content as Readonly<Record<string, unknown>>) : undefined;
  const id = typeof manifestFields?.['id'] === 'string' ? manifestFields['id'] : undefined;
  const title = typeof manifestFields?.['title'] === 'string' ? manifestFields['title'] : undefined;
  const failed = (extra: ReadonlyArray<HomebrewProblemView>): { status: HomebrewPackStatus } => ({
    status: { location, form: 'source', id, title, entries: 0, kinds: {}, ok: false, problems: [...problems, ...extra] },
  });

  if (manifest === undefined) {
    return failed([{ file: location, message: 'has no pack.yaml (or pack.json) naming the pack' }]);
  }

  if (problems.length > 0) {
    return failed([]);
  }

  const source: HomebrewSource = { manifest, files: parsed.filter((file) => file !== manifest) };

  try {
    const result = compileHomebrew(source, base);

    if (!result.ok) {
      return failed(
        result.problems.map((problem) => ({
          file: `${location}${problem.file}`,
          ...(problem.entry === undefined ? {} : { entry: problem.entry }),
          ...(problem.path === '' ? {} : { path: problem.path }),
          message: problem.message,
        })),
      );
    }

    const kinds = kindsOf(result.pack);

    return {
      pack: result.pack,
      status: { location, form: 'source', id: String(result.pack.id), title: String(result.contents.file.title), entries: entryCount(kinds), kinds, ok: true, problems: [] },
    };
  } catch (error) {
    return failed([{ file: location, message: `the compiler failed: ${describe(error)}` }]);
  }
}

/** A problem as one line, the way the CLI prints it: `homebrew/x/feat.yaml › Entry › rules.0: message`. */
export function problemLine(problem: HomebrewProblemView): string {
  return formatProblem({ file: problem.file, entry: problem.entry, path: problem.path ?? '', message: problem.message });
}
