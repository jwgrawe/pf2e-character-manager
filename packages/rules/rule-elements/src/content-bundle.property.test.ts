import { describe, expect, test } from 'bun:test';

import { contentId, EntrySlug, PackId } from '@pioneer/rules/core';
import { REGISTERED_KINDS } from '@pioneer/rules/sdk';
import type { RegisteredKind } from '@pioneer/rules/sdk';
import { EntryIdentityJson } from '@pioneer/rules/sdk/testing';
import { assert, property, shuffledSubarray, uniqueArray } from 'fast-check';
import type { Arbitrary } from 'fast-check';

import type { CanonicalJson } from './content-bundle';
import { BundleHash } from './content-bundle';
import { contentBundles } from './content-bundle-write';
import { packContentsFromFiles } from './content-pack-file';
import { contentEntryJson } from './testing';

const PACK = PackId.parse('homebrew');
const packFile = { id: PACK, title: 'Homebrew', publisher: 'Someone', license: 'homebrew' };
const ENTRIES_MAX = 4;

/** SHA-256, as the server takes it, cut to a bundle hash. */
function sha256(json: CanonicalJson): BundleHash {
  return BundleHash.parse(new Bun.CryptoHasher('sha256').update(json).digest('hex').slice(0, 16));
}

/** Valid entries of `kind` filed under one pack, with distinct slugs. */
function packEntries(kind: RegisteredKind): Arbitrary<ReadonlyArray<object>> {
  const rehomed = contentEntryJson(kind).map((json) => {
    const slug = EntrySlug.parse(EntryIdentityJson.parse(json).slug);

    return Object.assign(json, { pack: PACK, id: contentId(PACK, slug) });
  });

  return uniqueArray(rehomed, {
    selector: (json): string => EntryIdentityJson.parse(json).slug,
    minLength: 1,
    maxLength: ENTRIES_MAX,
  });
}

/** Entries of `kind` and the same entries in another order. */
function reordered(kind: RegisteredKind): Arbitrary<readonly [ReadonlyArray<object>, ReadonlyArray<object>]> {
  return packEntries(kind).chain((entries) =>
    shuffledSubarray([...entries], { minLength: entries.length }).map((shuffled) => [entries, shuffled] as const),
  );
}

describe('content bundles (properties)', () => {
  test.each([...REGISTERED_KINDS])('%s bundles hash the same for the same entries, in any order', (kind) => {
    assert(
      property(reordered(kind), ([entries, shuffled]) => {
        const once = contentBundles([packContentsFromFiles(packFile, [entries])], sha256);
        const again = contentBundles([packContentsFromFiles(structuredClone(packFile), [shuffled])], sha256);
        expect(again.manifest).toStrictEqual(once.manifest);
        expect(again.bodies).toStrictEqual(once.bodies);
      }),
    );
  });
});
