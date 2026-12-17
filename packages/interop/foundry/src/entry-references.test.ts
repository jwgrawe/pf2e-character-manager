import { describe, expect, test } from 'bun:test';

import { BookId, ContentId, contentId, ContentKind, EntrySlug, PackId } from '@pioneer/rules/sdk';
import { present } from '@pioneer/shared/kernel';

import { entryReferences, resolveUuid } from './entry-references';
import type { KnownEntry } from './entry-references';
import { entrySlugs } from './entry-slugs';
import { FoundryItemType } from './foundry-document';
import type { PackDocument } from './foundry-release';
import type { SelectedEntry } from './select-entries';

const DIVINE_MYSTERIES = PackId.parse('divine-mysteries');
const PLAYER_CORE = PackId.parse('player-core');
const DIVINE_MYSTERIES_BOOK = BookId.parse('divine-mysteries');

function document(pack: string, name: string, documentId: string): PackDocument {
  return {
    pack: { name: pack, directory: pack },
    path: `packs/pf2e/${pack}/${documentId}.json`,
    document: { _id: documentId, name, type: 'spell', img: 'icon.webp', system: { rules: [] } },
  };
}

function known(slug: string, foundry?: string, kind: ContentKind = ContentKind.Spell): KnownEntry {
  const entrySlug = EntrySlug.parse(slug);

  return {
    id: ContentId.parse(contentId(PLAYER_CORE, entrySlug)),
    pack: PLAYER_CORE,
    kind,
    slug: entrySlug,
    ...present({ foundry }),
  };
}

const uuid = (pack: string, idOrName: string): string => `Compendium.pf2e.${pack}.Item.${idOrName}`;

const heal = known('spell:heal', uuid('spells-srd', 'healId'));
const healDocument = document('spells-srd', 'Heal', 'healId');

describe('entryReferences', () => {
  test('resolves a release document an earlier import brought in to its entry, by id and by name', () => {
    const references = entryReferences(DIVINE_MYSTERIES, new Map(), { known: [heal], release: [healDocument] });

    expect(resolveUuid(references, uuid('spells-srd', 'healId'))).toBe(heal.id);
    expect(resolveUuid(references, uuid('spells-srd', 'Heal'))).toBe(heal.id);
  });

  test('never resolves a document to a known entry it was not imported from, whatever its name', () => {
    const glossary = document('bestiary-ability-glossary-srd', 'Heal', 'glossaryId');

    const references = entryReferences(DIVINE_MYSTERIES, new Map(), {
      known: [heal],
      release: [glossary],
    });

    expect(resolveUuid(references, uuid('bestiary-ability-glossary-srd', 'Heal'))).toBeUndefined();
  });

  test("resolves a name-form UUID to the one entry of its pack's kinds with that slug, when no entry keeps the UUID", () => {
    const holyWater = known('weapon:holy-water', undefined, ContentKind.Weapon);
    const symbol = known('equipment:religious-symbol-wooden', undefined, ContentKind.Equipment);
    const clanFeat = known('feat:clan-pistol', undefined, ContentKind.Feat);
    const clanWeapon = known('weapon:clan-pistol', undefined, ContentKind.Weapon);

    const references = entryReferences(DIVINE_MYSTERIES, new Map(), {
      known: [holyWater, symbol, clanFeat, clanWeapon],
    });

    expect(resolveUuid(references, uuid('equipment-srd', 'Holy Water'))).toBe(holyWater.id);
    expect(resolveUuid(references, uuid('equipment-srd', 'Religious Symbol (Wooden)'))).toBe(symbol.id);
    expect(resolveUuid(references, uuid('equipment-srd', 'Clan Pistol'))).toBe(clanWeapon.id);
    expect(resolveUuid(references, uuid('feats-srd', 'Clan Pistol'))).toBe(clanFeat.id);
    expect(resolveUuid(references, uuid('actionspf2e', 'Holy Water'))).toBeUndefined();

    const clashing = entryReferences(DIVINE_MYSTERIES, new Map(), {
      known: [
        known('armor:tough-skin', undefined, ContentKind.Armor),
        known('weapon:tough-skin', undefined, ContentKind.Weapon),
      ],
    });

    expect(resolveUuid(clashing, uuid('equipment-srd', 'Tough Skin'))).toBeUndefined();
    expect(resolveUuid(references, uuid('bestiary-ability-glossary-srd', 'Clan Pistol'))).toBeUndefined();
  });

  test.each([
    ["Moth's Supper", 'spell:moths-supper'],
    ['Déjà Vu', 'spell:deja-vu'],
    ['Animal Vision', 'spell:animal-vision'],
  ])('resolves the spell %s a deity grants by its name-form spells-srd UUID', (name, slug) => {
    const spell = known(slug);
    const references = entryReferences(DIVINE_MYSTERIES, new Map(), { known: [spell] });

    expect(resolveUuid(references, uuid('spells-srd', name))).toBe(spell.id);
    expect(resolveUuid(references, uuid('spells-srd', 'Wall of Radiance'))).toBeUndefined();
  });

  test("resolves the import's own document to its entry over a known one", () => {
    const own: SelectedEntry = { ...healDocument, type: FoundryItemType.Spell, book: DIVINE_MYSTERIES_BOOK };
    const references = entryReferences(DIVINE_MYSTERIES, entrySlugs([own]), { known: [heal], release: [healDocument] });
    const ownId = ContentId.parse(contentId(DIVINE_MYSTERIES, EntrySlug.parse('spell:heal')));

    expect(resolveUuid(references, uuid('spells-srd', 'healId'))).toBe(ownId);
  });
});
