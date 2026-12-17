import { describe, expect, test } from 'bun:test';

import { characterStatisticInputs, characterStatistics, DEITY_SLOT, slotContent } from '@pioneer/character/domain';
import type { CharacterDocument } from '@pioneer/character/domain';
import { documentFocus } from '@pioneer/interop/pathbuilder';
import type { PathbuilderFileJson } from '@pioneer/interop/pathbuilder';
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

/** A level 1 human storm druid: player-core's Druidic Order offers the legacy Storm Order beside the remaster one. */
const STORM_DRUID = {
  success: true,
  build: {
    name: 'Gale',
    class: 'Druid',
    level: 1,
    ancestry: 'Human',
    heritage: 'Skilled Human',
    background: 'Herbalist',
    keyability: 'wis',
    languages: ['Common'],
    rituals: [],
    abilities: {
      str: 10,
      dex: 14,
      con: 14,
      int: 10,
      wis: 18,
      cha: 10,
      breakdown: {
        ancestryFree: ['Wis', 'Con'],
        ancestryBoosts: [],
        ancestryFlaws: [],
        backgroundBoosts: ['Wis', 'Con'],
        classBoosts: ['Wis'],
        mapLevelledBoosts: { '1': ['Wis', 'Dex', 'Con', 'Str'] },
      },
    },
    proficiencies: {},
    mods: {},
    feats: [['Storm Born', null, 'Awarded Feat', 1]],
    specials: ['Anathema', 'Storm Order', 'Wildsong', 'Voice of Nature', 'Druid Spellcasting'],
    focus: {
      primal: {
        wis: { abilityBonus: 4, proficiency: 2, itemBonus: 0, focusCantrips: [], focusSpells: ['Tempest Surge'] },
      },
    },
    focusPoints: 1,
  },
};

/** Player Core's Tempest Surge, the focus spell the remaster Storm Order grants. */
const TEMPEST_SURGE = '61f84b31-8da0-5b2f-89a8-9ae353d08524';

/** Player Core with the legacy Core Rulebook beside it, whose Storm Order shares the remaster one's name. */
const withLegacy = new ContentRegistry();

await Promise.all(
  contentCatalog
    .filter((loader) => ['core-rules', 'player-core', 'core-rulebook'].includes(String(loader.id)))
    .map(async (loader) => withLegacy.load(loader)),
);

/** `exported` imported over the packs `content` holds. */
async function importedDocument(exported: PathbuilderFileJson, content: ContentRegistry): Promise<CharacterDocument> {
  const service = new PathbuilderImportService(
    {
      characters: new InMemoryCharacterRepository(),
      content: { registry: async () => content },
      variants: new InMemoryCharacterVariantRepository(),
    },
    fixedClock('2026-12-17T10:00:00Z'),
  );

  return (await service.importPathbuilder(UserId.parse(newId()), exported)).character.document;
}

/** The character's statistic `selector` once `exported` is imported over the official packs. */
async function imported(exported: PathbuilderFileJson, selector: string): Promise<unknown> {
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

describe('a Pathbuilder storm druid', () => {
  test('takes the Storm Order from the book its class is from, so the order grants Tempest Surge and a Focus Point', async () => {
    const slots = slotContent(withLegacy, [], true);
    const focus = documentFocus(await importedDocument(STORM_DRUID, withLegacy), slots);
    const spells = focus.entries.flatMap(({ entry }) => entry.focusSpells.map(String));

    expect(spells).toEqual([TEMPEST_SURGE]);
    expect(Number(focus.pool)).toBe(1);
  });
});

/** Player Core with Divine Mysteries, whose deities (Sarenrae among them) a cleric's choices read. */
const withDeities = new ContentRegistry();

await Promise.all(
  contentCatalog
    .filter((loader) => ['core-rules', 'player-core', 'divine-mysteries'].includes(String(loader.id)))
    .map(async (loader) => withDeities.load(loader)),
);

/** The level 1 cloistered cleric of Sarenrae, her domain, font and sanctification among the specials (E13). */
const SUN_CLERIC = {
  ...CLOISTERED,
  build: {
    ...CLOISTERED.build,
    level: 1,
    abilities: {
      ...CLOISTERED.build.abilities,
      breakdown: { ...CLOISTERED.build.abilities.breakdown, mapLevelledBoosts: { '1': ['Wis', 'Dex', 'Con', 'Cha'] } },
    },
    specials: ['Deity', 'Healing Font', 'Cleric Spellcasting', 'Cloistered Cleric', 'Domain: Sun', 'Anathema', 'Holy'],
    feats: [['Domain Initiate', null, 'Awarded Feat', 1]],
  },
};

describe('a Pathbuilder cleric of Sarenrae (E13)', () => {
  test('worships her, and the specials answer the domain, the font and the sanctification', async () => {
    const document = await importedDocument(SUN_CLERIC, withDeities);
    const slots = slotContent(withDeities);
    const picks = Object.values(document.build.choices).map(String);

    // Divine Mysteries' Sarenrae.
    expect(String(document.build.choices[DEITY_SLOT])).toBe('a00eceeb-c27a-5190-acc6-0c78bd7ac66c');
    expect(picks).toEqual(expect.arrayContaining(['sun', 'heal', 'holy']));
    // Sarenrae's domains include Healing, which "Healing Font" doesn't answer: that special is the Divine Font's.
    // The Sun domain's initial spell: one focus spell, one Focus Point.
    expect(Number(documentFocus(document, slots).pool)).toBe(1);
  });
});
