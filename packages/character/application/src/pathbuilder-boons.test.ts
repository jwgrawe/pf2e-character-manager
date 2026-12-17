import { describe, expect, test } from 'bun:test';

import type { PathbuilderFileJson } from '@pioneer/interop/pathbuilder';
import { briarRoseExport, mordredExport } from '@pioneer/interop/pathbuilder/testing';
import { ContentPackBuilder, fixedContent } from '@pioneer/rules/rule-elements/testing';
import { Attribute, ContentId, ContentKind } from '@pioneer/rules/sdk';
import { fixedClock, newId, UserId } from '@pioneer/shared/kernel';

import { InMemoryCharacterRepository } from './in-memory-character-repository';
import { InMemoryCharacterVariantRepository } from './in-memory-character-variant-repository';
import { PathbuilderImportService } from './pathbuilder-import-service';

const all = Object.values(Attribute);

const pack = new ContentPackBuilder()
  .withId('evergreen')
  .withAncestry('human', { boosts: [all] })
  .withAncestry('goloma', { boosts: [all] })
  .withBackground('cursed', [['cha', 'str'], all])
  .withClass('champion', ['str', 'dex'])
  .withEffect('harvestmans-blessing', 1, [
    { key: 'FlatModifier', selectors: ['hp'], type: 'untyped', value: '@level' },
  ]);

const blessing = ContentId.parse(pack.idOf(ContentKind.Effect, 'harvestmans-blessing'));

async function boonsOf(
  raw: PathbuilderFileJson,
  content: ContentPackBuilder = pack,
): Promise<ReadonlyArray<ContentId>> {
  const importer = new PathbuilderImportService(
    {
      characters: new InMemoryCharacterRepository(),
      content: fixedContent(content.build()),
      variants: new InMemoryCharacterVariantRepository(),
    },
    fixedClock('2026-10-07T10:00:00Z'),
  );

  const { character } = await importer.importPathbuilder(UserId.parse(newId()), raw);

  return character.document.build.boons;
}

describe('PathbuilderImportService.importPathbuilder: Harvestman’s Blessing', () => {
  test('puts the boon in the build when bonus Hit Points equal the level', async () => {
    expect(await boonsOf(briarRoseExport)).toStrictEqual([blessing]);
  });

  test('puts none for an export with bonus Hit Points per level only (Toughness)', async () => {
    expect(await boonsOf(mordredExport)).toStrictEqual([]);
  });

  test.each([0, 10, 12])('puts none when bonus Hit Points are %d at level 11', async (bonushp) => {
    const raw: PathbuilderFileJson = {
      ...briarRoseExport,
      build: { ...briarRoseExport.build, attributes: { ...briarRoseExport.build.attributes, bonushp } },
    };

    expect(await boonsOf(raw)).toStrictEqual([]);
  });

  test('puts none when no loaded pack defines the boon', async () => {
    const bare = new ContentPackBuilder()
      .withId('evergreen')
      .withAncestry('human', { boosts: [all] })
      .withAncestry('goloma', { boosts: [all] })
      .withBackground('cursed', [['cha', 'str'], all])
      .withClass('champion', ['str', 'dex']);

    expect(await boonsOf(briarRoseExport, bare)).toStrictEqual([]);
  });
});
