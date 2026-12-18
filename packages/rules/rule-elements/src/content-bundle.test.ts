import { describe, expect, test } from 'bun:test';

import type { ContentId, RichText } from '@pioneer/rules/core';
import { RichTextString } from '@pioneer/rules/core';

import {
  bundlePath,
  ByteCount,
  canonicalJson,
  contentPackFromBundles,
  descriptionFromBundle,
  descriptionShard,
  PackBundles,
} from './content-bundle';
import type { BundleFile } from './content-bundle';
import type { ContentBundles } from './content-bundle-write';
import { contentPackFromFiles } from './content-pack-file';
import {
  ancestry,
  bodyOf,
  bundles,
  common,
  contentIdOf,
  draconic,
  fetched,
  idOf,
  kindOf,
  language,
  onlyPack,
  PACK,
  packFile,
} from './testing/content-bundle-fixtures';

/** Every file a pack's manifest names. */
function filesOf(pack: PackBundles): ReadonlyArray<BundleFile> {
  const kinds = pack.kinds.flatMap((kind) =>
    [kind.mechanics, kind.names, kind.descriptions.map(({ file }) => file)].flat(),
  );

  return [pack.file, ...kinds];
}

/** `id`'s description as the bundles give it: undefined when its shard does not exist or does not hold it. */
function descriptionOf(built: ContentBundles, kind: string, id: ContentId): RichText | undefined {
  const shard = kindOf(built, kind).descriptions.find((each) => each.shard === descriptionShard(id));

  return shard === undefined ? undefined : descriptionFromBundle(bodyOf(built, shard.file), id)?.text;
}

describe('contentBundles', () => {
  test('names a pack file and, per kind in kind order, a mechanics and a names bundle', () => {
    const built = bundles();
    const pack = onlyPack(built);
    expect(pack.id).toBe(PACK);
    expect(pack.file).toMatch(/^pack\.[\da-f]{16}\.json$/u);
    expect(pack.kinds.map((kind) => kind.kind)).toStrictEqual(['ancestry', 'language']);
    expect(kindOf(built, 'language').mechanics).toMatch(/^language\.mech\.[\da-f]{16}\.json$/u);
    expect(kindOf(built, 'language').names).toMatch(/^language\.names\.en\.[\da-f]{16}\.json$/u);
  });

  test('holds a body for every file the manifest names, and no other', () => {
    const built = bundles();
    const named = filesOf(onlyPack(built)).map((file) => bundlePath(PACK, file));
    expect([...built.bodies.keys()].toSorted()).toStrictEqual(named.toSorted());
  });

  test('mechanics leave out names and descriptions, sorted by id', () => {
    const built = bundles();
    const mechanics = bodyOf(built, kindOf(built, 'language').mechanics);
    const sortedIds = [idOf('language:common'), idOf('language:draconic')].toSorted();
    expect(mechanics).toMatchObject(sortedIds.map((id) => ({ id, kind: 'language' })));
    expect(JSON.stringify(mechanics)).not.toContain('Common');
    expect(JSON.stringify(mechanics)).not.toContain('description');
  });

  test('names map each id to its name', () => {
    const built = bundles();
    const names = bodyOf(built, kindOf(built, 'language').names);
    expect(names).toStrictEqual({
      [idOf('language:common')]: { name: 'Common' },
      [idOf('language:draconic')]: { name: 'Draconic' },
    });
  });

  test('descriptions are sharded by id prefix, one bundle per shard in use', () => {
    const { descriptions } = kindOf(bundles(), 'language');
    const ids = [contentIdOf('language:common'), contentIdOf('language:draconic')];
    const shards = new Set(ids.map((id) => descriptionShard(id)));
    expect(descriptions.map(({ shard }) => shard)).toStrictEqual([...shards].toSorted());
    const stems = descriptions.map(({ file }) => file.replace(/\.[\da-f]{16}\.json$/u, ''));
    expect(stems).toStrictEqual(descriptions.map(({ shard }) => `language.desc.en.${shard}`));
  });

  test('a shard maps the ids in it to their descriptions', () => {
    const description = descriptionOf(bundles(), 'language', contentIdOf('language:common'));
    expect(description).toStrictEqual([
      { type: 'paragraph', content: [{ type: 'text', text: RichTextString.parse('Common is spoken.') }] },
    ]);
  });

  test('an entry without a description is in no shard', () => {
    const silent = { ...language('draconic', 'Draconic'), description: [] };
    const built = bundles([ancestry, common, silent]);
    expect(descriptionOf(built, 'language', contentIdOf('language:draconic'))).toBeUndefined();
    expect(descriptionOf(built, 'language', contentIdOf('language:common'))).toBeDefined();
  });

  test('a kind none of whose entries has a description has no description bundles', () => {
    const silent = { ...language('draconic', 'Draconic'), description: [] };
    expect(kindOf(bundles([silent]), 'language').descriptions).toStrictEqual([]);
  });

  test('a changed description changes only its shard', () => {
    const before = bundles();

    const reworded = {
      ...language('draconic', 'Draconic'),
      description: [{ type: 'paragraph', content: [{ type: 'text', text: 'Dragons speak it.' }] }],
    };

    const after = bundles([ancestry, common, reworded]);
    const [was, now] = [kindOf(before, 'language'), kindOf(after, 'language')];
    expect(now.mechanics).toBe(was.mechanics);
    expect(now.names).toBe(was.names);
    const changed = now.descriptions.filter(({ file }, index) => file !== was.descriptions[index]?.file);
    const draconicShard = descriptionShard(contentIdOf('language:draconic'));
    expect(changed.map(({ shard }) => shard)).toStrictEqual([draconicShard]);
  });

  test('a reordered file gives the same bundles', () => {
    expect(bundles([draconic, common, ancestry])).toStrictEqual(bundles());
  });

  test('a changed name changes only that kind’s names bundle', () => {
    const before = bundles();
    const after = bundles([ancestry, common, language('draconic', 'Dragon')]);
    expect(onlyPack(after).file).toBe(onlyPack(before).file);
    expect(kindOf(after, 'ancestry')).toStrictEqual(kindOf(before, 'ancestry'));
    expect(kindOf(after, 'language').mechanics).toBe(kindOf(before, 'language').mechanics);
    expect(kindOf(after, 'language').names).not.toBe(kindOf(before, 'language').names);
  });
});

describe('contentPackFromBundles', () => {
  test('reads back the definitions the files give', () => {
    const fromFiles = contentPackFromFiles(packFile, [[ancestry, common, draconic]]);
    const fromBundles = fetched(bundles(), ['ancestry', 'language']);
    expect(fromBundles.manifest).toStrictEqual(fromFiles.manifest);
    // A bundle keeps descriptions in their own shards, so its ancestries come back without their text.
    const withoutText = (ancestries: typeof fromFiles.ancestries) => ancestries.map(({ description: _text, ...rest }) => rest);
    expect(withoutText(fromBundles.ancestries)).toStrictEqual(withoutText(fromFiles.ancestries));
    expect(fromBundles.ancestries.map((each) => each.description)).toStrictEqual([[]]);
    expect(fromBundles.otherEntries.map((entry) => String(entry.name))).toStrictEqual(['Common', 'Draconic']);
  });

  test('entries come back as the checked files give them, without being checked again', () => {
    const checked = contentPackFromFiles(packFile, [
      [ancestry, { ...common, description: [] }, { ...draconic, description: [] }],
    ]);

    const fromBundles = fetched(bundles(), ['ancestry', 'language']);
    expect(fromBundles.otherEntries).toStrictEqual(checked.otherEntries);
  });

  test('holds only the kinds fetched', () => {
    const pack = fetched(bundles(), ['ancestry']);
    expect(pack.ancestries).toHaveLength(1);
    expect(pack.otherEntries).toHaveLength(0);
  });

  test('an entry with no name is refused', () => {
    const built = bundles();
    const { file } = onlyPack(built);
    const { mechanics } = kindOf(built, 'language');
    const unnamed = [{ mechanics: bodyOf(built, mechanics), names: {} }];
    expect(() => contentPackFromBundles(bodyOf(built, file), unnamed)).toThrow(
      `No name for content entry ${idOf('language:common')}`,
    );
  });
});

describe('descriptionFromBundle', () => {
  test('is undefined for an id the shard does not hold', () => {
    expect(descriptionFromBundle({}, contentIdOf('language:common'))).toBeUndefined();
  });

  test('refuses a shard that is not descriptions', () => {
    const shard = { [idOf('language:common')]: 'text' };
    expect(() => descriptionFromBundle(shard, contentIdOf('language:common'))).toThrow();
  });
});

/** The sizes a pack's manifest entry lists, by file. */
function sizesOf(pack: PackBundles): Record<string, ByteCount> {
  if (pack.sizes === undefined) {
    throw new Error('Expected sizes in the manifest');
  }

  return pack.sizes;
}

describe('manifest sizes', () => {
  test('sizes every file the manifest names, as the bytes served', () => {
    const built = bundles();
    const pack = onlyPack(built);
    const files = filesOf(pack);

    const served = files.map((file) => {
      const json = canonicalJson(bodyOf(built, file));

      return ByteCount.parse(new TextEncoder().encode(json).length);
    });

    expect(Object.keys(sizesOf(pack)).toSorted()).toEqual([...files].toSorted());
    expect(files.map((file) => sizesOf(pack)[file])).toEqual(served);
  });

  test('still reads a manifest from a build that had no sizes', () => {
    const { sizes: _sizes, ...older } = onlyPack(bundles());
    expect(PackBundles.parse(older)).toEqual(older);
  });
});
