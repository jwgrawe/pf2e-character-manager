import { describe, expect, test } from 'bun:test';

import { characterStatisticInputs, characterStatistics, slotContent } from '@pioneer/character/domain';
import { contentCatalog } from '@pioneer/rules/catalog/official-packs';
import { ContentRegistry } from '@pioneer/rules/rule-elements';
import { fixedClock, newId, UserId } from '@pioneer/shared/kernel';

import { InMemoryCharacterRepository } from './in-memory-character-repository';
import { InMemoryCharacterVariantRepository } from './in-memory-character-variant-repository';
import { PathbuilderImportService } from './pathbuilder-import-service';

const registry = new ContentRegistry();

await Promise.all(
  contentCatalog
    .filter((loader) => ['core-rules', 'player-core', 'dark-archive-remastered'].includes(String(loader.id)))
    .map(async (loader) => registry.load(loader)),
);

/** A level 7 human cloistered cleric as Pathbuilder exports one: Wisdom 18, the doctrine among its specials. */
const CLOISTERED = {
  success: true,
  build: {
    name: 'Kyra',
    class: 'Cleric',
    level: 7,
    ancestry: 'Human',
    heritage: 'Versatile Human',
    background: 'Acolyte',
    deity: 'Sarenrae',
    keyability: 'wis',
    languages: ['Common'],
    rituals: [],
    abilities: {
      str: 12,
      dex: 16,
      con: 14,
      int: 10,
      wis: 18,
      cha: 14,
      breakdown: {
        ancestryFree: ['Wis', 'Dex'],
        ancestryBoosts: [],
        ancestryFlaws: [],
        backgroundBoosts: ['Wis', 'Str'],
        classBoosts: ['Wis'],
        mapLevelledBoosts: { '1': ['Wis', 'Dex', 'Con', 'Cha'], '5': ['Dex', 'Con', 'Cha', 'Str'] },
      },
    },
    proficiencies: { castingDivine: 4 },
    mods: {},
    feats: [],
    specials: ['Cleric Spellcasting', 'Cloistered Cleric', 'Second Doctrine', 'Third Doctrine'],
  },
};

/** A level 1 elf psychic of the precise discipline, whose key attribute (Intelligence) its subconscious mind gives. */
const PSYCHIC = {
  success: true,
  build: {
    name: 'Mind',
    class: 'Psychic',
    level: 1,
    ancestry: 'Elf',
    heritage: 'Ancient Elf',
    background: 'Scholar',
    keyability: 'int',
    languages: ['Common', 'Elven'],
    rituals: [],
    abilities: {
      str: 10,
      dex: 14,
      con: 12,
      int: 18,
      wis: 12,
      cha: 10,
      breakdown: {
        ancestryFree: ['Con'],
        ancestryBoosts: ['Dex', 'Int'],
        ancestryFlaws: ['Con'],
        backgroundBoosts: ['Int', 'Wis'],
        classBoosts: ['Int'],
        mapLevelledBoosts: { '1': ['Int', 'Dex', 'Con', 'Str'] },
      },
    },
    proficiencies: {},
    mods: {},
    feats: [],
    specials: ['Psychic Spellcasting', 'The Distant Grasp', 'Precise Discipline'],
  },
};

/** The character's statistic `selector` once `exported` is imported over the official packs. */
async function imported(exported: object, selector: string): Promise<unknown> {
  const service = new PathbuilderImportService(
    {
      characters: new InMemoryCharacterRepository(),
      content: { registry: async () => registry },
      variants: new InMemoryCharacterVariantRepository(),
    },
    fixedClock('2026-12-17T10:00:00Z'),
  );

  const { character } = await service.importPathbuilder(UserId.parse(newId()), exported);
  const context = { registry, slots: slotContent(registry), variants: [] };
  const inputs = characterStatisticInputs(registry, character.document, context);
  const statistics = characterStatistics(character.document, { ...context, inputs });

  return [...statistics].find(([each]) => String(each) === selector)?.[1];
}

describe('a Pathbuilder psychic (E5)', () => {
  test('has the subconscious mind its specials name, so its key attribute and class inputs are known', async () => {
    // Trained +3 at level 1, Int +4 from the subconscious mind's key attribute; elf 6 + psychic 6 + Con 1 (boost, flaw,
    // boost).
    expect(await imported(PSYCHIC, 'class-dc')).toMatchObject({ ok: true, total: 10 + 3 + 4 });
    expect(await imported(PSYCHIC, 'hp:max')).toMatchObject({ ok: true, total: 6 + 6 + 1 });
  });
});

describe('a Pathbuilder cleric (E6)', () => {
  test('has the doctrine its specials name, so its spellcasting reaches expert at 7', async () => {
    const dc = await imported(CLOISTERED, 'spell-dc:cleric');

    // Third Doctrine (Cloistered Cleric) at 7: expert, +11 at level 7; Wisdom +4.
    expect(dc).toMatchObject({ ok: true, total: 10 + 11 + 4 });
  });
});
