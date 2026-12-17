/**
 * Build-time content bundling (engine backlog P1).
 *
 * Reads every official pack the catalog knows (`content/packs/<pack>/*.json`), validates it exactly as the engine's
 * own loader does (zod schemas plus the book-registry source check), and writes one pre-decoded bundle per pack to
 * `public/content/<pack>.json`, plus `public/content/index.json` describing them. At runtime the app fetches only the
 * bundles of the books that are enabled and registers them through the engine's trusted path
 * (`contentPackFromKindEntries`), skipping the second validation that makes a cold load slow.
 *
 * Usage: `bun scripts/bundle-content.ts [--force] [--only=player-core,gm-core]`
 * A bundle is rebuilt only when its pack directory changed since it was written, unless `--force` is given.
 *
 * It also writes `public/content/samples/our-campaign.json`: the owner's campaign homebrew sources
 * (`content/homebrew-examples/our-campaign`), which the Homebrew page offers to copy into a library as a sample.
 */
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { bookRegistry } from '@pioneer/rules/books';
import { officialPacks } from '@pioneer/rules/catalog/official-packs';
import { ContentPackFile } from '@pioneer/rules/rule-elements';
import type { PackContentsLoader } from '@pioneer/rules/rule-elements';
import { BookId } from '@pioneer/rules/sdk';
import * as z from 'zod';

import { BUNDLE_FORMAT, CORE_RULES_PACK, DEFAULT_BOOKS } from '../src/engine/content-index';
import type { BundleIndex, PackBundleInfo } from '../src/engine/content-index';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../../..');
const packsDir = join(repoRoot, 'content/packs');
const outDir = resolve(here, '../public/content');
const samplesDir = join(repoRoot, 'content/homebrew-examples');
const SAMPLES = ['our-campaign'];

/** Copies the sample homebrew sources into one JSON file per sample: `{ directory, files: [{ name, text }] }`. */
async function writeSamples(): Promise<void> {
  await mkdir(join(outDir, 'samples'), { recursive: true });

  for (const sample of SAMPLES) {
    const dir = join(samplesDir, sample);
    const names = (await readdir(dir)).filter((name) => /\.(?:ya?ml|json)$/u.test(name)).toSorted();
    const files = await Promise.all(names.map(async (name) => ({ name, text: await readFile(join(dir, name), 'utf8') })));
    await writeFile(join(outDir, 'samples', `${sample}.json`), `${JSON.stringify({ directory: sample, files }, null, 2)}\n`);
    console.log(`  sample homebrew ${sample}: ${files.length} files`);
  }
}

const args = new Set(process.argv.slice(2));
const force = args.has('--force');
const onlyArg = [...args].find((arg) => arg.startsWith('--only='));
const only = onlyArg === undefined ? undefined : new Set(onlyArg.slice('--only='.length).split(','));

/** Newest modification time of any file under `dir`, in ms. */
async function newestMtime(dir: string): Promise<number> {
  let newest = 0;

  for (const entry of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (entry.isFile()) {
      newest = Math.max(newest, (await stat(join(entry.parentPath, entry.name))).mtimeMs);
    }
  }

  return newest;
}

async function mtimeOrZero(path: string): Promise<number> {
  try {
    return (await stat(path)).mtimeMs;
  } catch {
    return 0;
  }
}

/** Book metadata the settings screen shows; packs that are not books (core-rules, evergreen) have none. */
function bookInfo(id: string): Pick<PackBundleInfo, 'remaster' | 'released'> {
  const parsed = BookId.safeParse(id);
  const book = parsed.success ? bookRegistry.book(parsed.data) : undefined;

  return book === undefined
    ? {}
    : { remaster: book.remaster, ...(book.released === undefined ? {} : { released: String(book.released) }) };
}

async function bundle(loader: PackContentsLoader, previous: PackBundleInfo | undefined): Promise<PackBundleInfo> {
  const id = String(loader.id);
  const out = join(outDir, `${id}.json`);
  const sourceMtime = await newestMtime(join(packsDir, id));

  if (!force && previous !== undefined && (await mtimeOrZero(out)) > sourceMtime) {
    return previous;
  }

  const started = performance.now();
  // Validates every entry and checks every source reference against the book registry; throws on bad content.
  const contents = await loader.load();
  const body = JSON.stringify({
    format: BUNDLE_FORMAT,
    file: z.encode(ContentPackFile, contents.file),
    entries: contents.entries,
  });

  await writeFile(out, body);

  const kinds: Record<string, number> = {};

  for (const entry of contents.entries) {
    kinds[entry.kind] = (kinds[entry.kind] ?? 0) + 1;
  }

  console.log(`  ${id}: ${contents.entries.length} entries, ${(body.length / 1e6).toFixed(1)} MB in ${Math.round(performance.now() - started)} ms`);

  return {
    id,
    title: contents.file.title,
    publisher: contents.file.publisher,
    license: contents.file.license,
    ...bookInfo(id),
    entries: contents.entries.length,
    bytes: body.length,
    kinds,
  };
}

async function readPreviousIndex(): Promise<BundleIndex | undefined> {
  try {
    const file = Bun.file(join(outDir, 'index.json'));

    return (await file.exists()) ? ((await file.json()) as BundleIndex) : undefined;
  } catch {
    return undefined;
  }
}

async function main(): Promise<void> {
  await mkdir(outDir, { recursive: true });
  const previous = force ? undefined : await readPreviousIndex();
  const previousById = new Map(previous?.format === BUNDLE_FORMAT ? previous.packs.map((pack) => [pack.id, pack]) : []);
  const started = performance.now();
  const packs: Array<PackBundleInfo> = [];

  console.log(`Bundling content packs into ${outDir}`);

  for (const loader of officialPacks) {
    const id = String(loader.id);
    const kept = previousById.get(id);

    if (only !== undefined && !only.has(id) && id !== CORE_RULES_PACK) {
      if (kept !== undefined) {
        packs.push(kept);
      }

      continue;
    }

    packs.push(await bundle(loader, kept));
  }

  const index: BundleIndex = { format: BUNDLE_FORMAT, defaultBooks: [...DEFAULT_BOOKS], packs };
  await writeFile(join(outDir, 'index.json'), `${JSON.stringify(index, null, 2)}\n`);

  await writeSamples();
  const total = packs.reduce((sum, pack) => sum + pack.bytes, 0);
  console.log(`Done: ${packs.length} packs, ${(total / 1e6).toFixed(1)} MB in ${((performance.now() - started) / 1000).toFixed(1)} s`);
}

await main();
