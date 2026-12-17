import { describe, expect, test } from 'bun:test';

import type { PathbuilderFileJson } from '@pioneer/interop/pathbuilder';
import { briarRoseExport } from '@pioneer/interop/pathbuilder/testing';
import { ContentPackBuilder, fixedContent } from '@pioneer/rules/rule-elements/testing';
import { Attribute } from '@pioneer/rules/sdk';
import { fixedClock, newId, UserId } from '@pioneer/shared/kernel';

import { InMemoryCharacterRepository } from './in-memory-character-repository';
import { InMemoryCharacterVariantRepository } from './in-memory-character-variant-repository';
import { PathbuilderImportService } from './pathbuilder-import-service';

const all = Object.values(Attribute);

/** A heritage that sets its ancestry's Hit Points 4 higher, as the packs write Great Kholo or Hold-Scarred Orc. */
function packWith(heritageAncestry: string): ContentPackBuilder {
  return new ContentPackBuilder()
    .withId('hardy')
    .withAncestry('goloma', { boosts: [all] })
    .withAncestry('human', { boosts: [all] })
    .withHeritage('vigilant-goloma', heritageAncestry, [
      { key: 'FlatModifier', selectors: ['hp'], type: 'untyped', value: 4 },
    ]);
}

/** Briar Rose (a vigilant goloma, level 11) with `bonushp` bonus Hit Points. */
function withBonus(bonushp: number): PathbuilderFileJson {
  return {
    ...briarRoseExport,
    build: { ...briarRoseExport.build, attributes: { ...briarRoseExport.build.attributes, bonushp } },
  };
}

/** The Max HP lines of the custom effects the import gives the character. */
async function bonusLines(raw: PathbuilderFileJson, pack: ContentPackBuilder): Promise<ReadonlyArray<number>> {
  const importer = new PathbuilderImportService(
    {
      characters: new InMemoryCharacterRepository(),
      content: fixedContent(pack.build()),
      variants: new InMemoryCharacterVariantRepository(),
    },
    fixedClock('2026-12-17T10:00:00Z'),
  );

  const { character } = await importer.importPathbuilder(UserId.parse(newId()), raw);

  return character.document.customEffects.flatMap((effect) => effect.lines.map((line) => Number(line.value)));
}

describe('PathbuilderImportService.importPathbuilder: bonus Hit Points', () => {
  test('leaves out the Hit Points the picked heritage gives, which Pathbuilder counts in its bonus', async () => {
    expect(await bonusLines(withBonus(4), packWith('goloma'))).toStrictEqual([]);
  });

  test('keeps the rest of the bonus beyond the heritage', async () => {
    expect(await bonusLines(withBonus(7), packWith('goloma'))).toStrictEqual([3]);
  });

  test('keeps the whole bonus when the heritage is not placed (another ancestry’s)', async () => {
    expect(await bonusLines(withBonus(4), packWith('human'))).toStrictEqual([4]);
  });
});
