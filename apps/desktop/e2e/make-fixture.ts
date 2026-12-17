/**
 * Writes a Pioneer character file for the end-to-end import test, made the same way the app makes one (the engine's
 * character generator over the default books). Usage: `bun e2e/make-fixture.ts <out.json>`
 */
import { writeFile } from 'node:fs/promises';

import { DEFAULT_BOOKS } from '../src/engine/content-index';
import { DesktopEngine } from '../src/engine/desktop-engine';
import { catalogFetcher } from '../src/engine/testing/catalog-fetcher';

const out = process.argv[2] ?? 'imported-fighter.json';
const engine = new DesktopEngine(catalogFetcher);
await engine.configure({ books: [...DEFAULT_BOOKS], homebrew: [] });
const created = await engine.generate({ name: 'Imported Ironfist', role: 'tank', seed: 20261217 });
await writeFile(out, created.text);
console.log(`Wrote ${out}: ${created.summary.name}, ${created.summary.ancestry} ${created.summary.className}`);
