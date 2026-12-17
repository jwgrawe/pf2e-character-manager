/**
 * A `BundleFetcher` for tests (Bun only): builds the same bundles `scripts/bundle-content.ts` writes, in memory and
 * straight from `content/packs`, so tests never depend on build output. Bundles go through a JSON round trip, as a
 * fetched file would.
 */
import { officialPacks } from '@pioneer/rules/catalog/official-packs';
import { ContentPackFile } from '@pioneer/rules/rule-elements';
import * as z from 'zod';

import { BUNDLE_FORMAT, DEFAULT_BOOKS } from '../content-index';
import type { BundleFetcher } from '../content-loader';

export const catalogFetcher: BundleFetcher = async (file) => {
  if (file === 'index.json') {
    return {
      format: BUNDLE_FORMAT,
      defaultBooks: DEFAULT_BOOKS,
      packs: officialPacks.map((loader) => ({
        id: String(loader.id),
        title: String(loader.id),
        publisher: '',
        license: '',
        entries: 0,
        bytes: 0,
        kinds: {},
      })),
    };
  }

  const id = file.replace(/\.json$/u, '');
  const loader = officialPacks.find((candidate) => String(candidate.id) === id);

  if (loader === undefined) {
    throw new Error(`No pack ${id}`);
  }

  const contents = await loader.load();

  return JSON.parse(
    JSON.stringify({ format: BUNDLE_FORMAT, file: z.encode(ContentPackFile, contents.file), entries: contents.entries }),
  );
};
