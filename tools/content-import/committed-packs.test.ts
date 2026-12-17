import { describe, expect, test } from 'bun:test';
import path from 'node:path';

import { Glob } from 'bun';

import { canonicalJson } from './canonical-json.ts';

const ROOT = path.resolve(import.meta.dir, '..', '..');

/** The Pet feat's id: a familiar is not a pet, so only the entries that give a pet may grant it. */
const PET_FEAT = '6bcc37b0-6da4-5c79-90d8-ab7d17f63b9d';

const PET_GIVERS: ReadonlySet<string> = new Set([
  'Beast Trainer',
  'Eagle Hunter',
  'Elver Pet',
  'Friend of the Sea',
  "Pirate's Pet",
]);

const PATTERNS = ['content/packs/**/*.json', 'content/import/*.json'];

async function committedFiles(): Promise<ReadonlyArray<string>> {
  const found = await Promise.all(
    PATTERNS.map(async (pattern) => Array.fromAsync(new Glob(pattern).scan({ cwd: ROOT }))),
  );

  return found.flat().toSorted();
}

describe('committed pack files', () => {
  test('are in the canonical layout, so a re-run of the importer gives no diff', async () => {
    const files = await committedFiles();

    const read = await Promise.all(
      files.map(async (file) => ({ file, text: await Bun.file(path.join(ROOT, file)).text() })),
    );

    const uncanonical = read.filter(({ text }) => canonicalJson(JSON.parse(text)) !== text).map(({ file }) => file);

    expect(files.length).toBeGreaterThan(0);
    expect(uncanonical).toStrictEqual([]);
  });

  test('only the entries that give a pet grant the Pet feat', async () => {
    const files = await committedFiles();

    const grants = await Promise.all(
      files.map(async (file) => {
        const entries: unknown = JSON.parse(await Bun.file(path.join(ROOT, file)).text());

        return (Array.isArray(entries) ? entries : []).flatMap((entry: { name?: string; rules?: unknown }) =>
          JSON.stringify(entry.rules ?? []).includes(PET_FEAT) && !PET_GIVERS.has(entry.name ?? '')
            ? [`${file}: ${entry.name}`]
            : [],
        );
      }),
    );

    expect(grants.flat()).toStrictEqual([]);
  });
});
