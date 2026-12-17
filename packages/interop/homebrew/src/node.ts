import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { contentCatalog } from '@pioneer/rules/catalog/official-packs';
import type { JsonValue } from '@pioneer/rules/core';
import { ContentRegistry } from '@pioneer/rules/rule-elements';

import type { CompiledHomebrew, HomebrewSource, HomebrewSourceFile } from './compile-homebrew';

/**
 * File access for the homebrew compiler, for the command line and tests: the compiler itself (`compileHomebrew`) is
 * pure, so the app can run it on sources it reads its own way.
 */

const MANIFEST_NAMES = ['pack.yaml', 'pack.yml', 'pack.json'];
const SOURCE_EXTENSIONS = new Set(['.yaml', '.yml', '.json']);

/** The pack every character reads: always loaded, since statistics and namespaces come from it. */
const CORE_RULES = 'core-rules';

/** Parses one source file by its extension: YAML or JSON. */
export function parseSourceFile(name: string, text: string): JsonValue {
  const extension = path.extname(name);

  // Bun's YAML parser returns plain data: scalars, lists and maps, which is JSON's model.
  return extension === '.json' ? (JSON.parse(text) as JsonValue) : (Bun.YAML.parse(text) as JsonValue);
}

/** Reads a homebrew source directory: `pack.yaml` (or `.yml`, `.json`) and every other YAML or JSON file in it. */
export async function readHomebrewSource(directory: string): Promise<HomebrewSource> {
  const names = (await readdir(directory)).filter((name) => SOURCE_EXTENSIONS.has(path.extname(name))).toSorted();
  const manifestName = MANIFEST_NAMES.find((name) => names.includes(name));

  if (manifestName === undefined) {
    throw new Error(`${directory} has no pack.yaml (or pack.json) naming the pack`);
  }

  const read = async (name: string): Promise<HomebrewSourceFile> => ({
    name,
    content: parseSourceFile(name, await readFile(path.join(directory, name), 'utf8')),
  });

  return {
    manifest: await read(manifestName),
    files: await Promise.all(names.filter((name) => !MANIFEST_NAMES.includes(name)).map(read)),
  };
}

/** The packs a source names in references and clones (`player-core/spell:fireball`), with the core rules. */
export function referencedPacks(source: HomebrewSource): ReadonlyArray<string> {
  const text = JSON.stringify(source.files.map(({ content }) => content));
  const known = new Set(contentCatalog.map(({ id }) => String(id)));
  const named = [...text.matchAll(/(?:@ref |\[\[|"clone":")(?<pack>[a-z\d-]+)\//gu)].map((match) => match.groups?.['pack'] ?? '');

  return [...new Set([CORE_RULES, ...named])].filter((id) => known.has(id));
}

/** A registry holding the official packs `ids` names: the content a homebrew source builds on. */
export async function officialContent(ids: ReadonlyArray<string>): Promise<ContentRegistry> {
  const registry = new ContentRegistry();
  const wanted = new Set(ids);
  await Promise.all(contentCatalog.filter(({ id }) => wanted.has(id)).map(async (loader) => registry.load(loader)));

  return registry;
}

/** Writes a compiled pack's files to `directory`, as `content/packs/<pack>/` holds them. */
export async function writeCompiledPack(compiled: CompiledHomebrew, directory: string): Promise<void> {
  await mkdir(directory, { recursive: true });

  await Promise.all(
    Object.entries(compiled.files).map(async ([name, value]) =>
      writeFile(path.join(directory, name), `${JSON.stringify(value, undefined, 2)}\n`),
    ),
  );
}
