import { describe, expect, test } from 'bun:test';

import { ContentId, ContentKind, contentPackId, PackId } from '@pioneer/rules/core';

import { ContentRegistry } from './content-registry';
import { supersessionOf } from './supersession';
import { ContentPackBuilder } from './testing/content-pack-builder';
import { putUnsupportedPacks } from './unsupported-packs';

const official = new ContentPackBuilder().withId('player-core').withFeat('sword');
const swordId = official.idOf(ContentKind.Feat, 'sword');
const sword = ContentId.parse(swordId);
const house = new ContentPackBuilder().withId('house').withFeat('blade', { supersedes: [swordId] });
const blade = ContentId.parse(house.idOf(ContentKind.Feat, 'blade'));

describe('supersessionOf', () => {
  test('a registry holding the homebrew pack replaces the official entry it names', () => {
    const registry = new ContentRegistry();
    registry.register(official.build());
    registry.register(house.build());

    expect(supersessionOf(registry).replacementFor(sword)).toBe(blade);
  });

  test('a registry without the pack leaves the official entry as it is', () => {
    const registry = new ContentRegistry();
    registry.register(official.build());

    expect(supersessionOf(registry).isReplaced(sword)).toBe(false);
  });

  test('an ancestry a homebrew pack files as a definition still replaces what it names', () => {
    const base = new ContentPackBuilder().withId('player-core').withAncestry('elf');
    const elf = ContentId.parse(base.idOf(ContentKind.Ancestry, 'elf'));
    const registry = new ContentRegistry();
    registry.register(base.build());
    registry.register(
      new ContentPackBuilder()
        .withId('house')
        .withAncestry('moon-elf', { supersedes: [elf] })
        .build(),
    );

    expect(supersessionOf(registry).isReplaced(elf)).toBe(true);
  });

  test('a pack kept only for held picks replaces nothing', () => {
    const registry = new ContentRegistry();
    registry.register(official.build());
    registry.register(house.build());
    putUnsupportedPacks(registry, [contentPackId(PackId.parse('house'))]);

    expect(supersessionOf(registry).isReplaced(sword)).toBe(false);
  });
});
