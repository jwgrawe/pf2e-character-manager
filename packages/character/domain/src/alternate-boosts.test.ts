import { describe, expect, test } from 'bun:test';

import { lookupOf } from '@pioneer/rules/grants/testing';
import { AncestryId, Attribute } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES } from '@pioneer/rules/sdk/testing';

import {
  ALTERNATE_BOOSTS,
  ALTERNATE_BOOSTS_SLOT,
  attributeModifiers,
  boostSlots,
  flawSlots,
  usesAlternateBoosts,
} from './attribute-boosts';
import type { CharacterDocument } from './character-document';
import { CharacterSlot, SlotStatus } from './character-slot';
import { characterSlots } from './character-slot-status';
import { BACKGROUND_SLOT, CHARACTER_ROOT_SLOTS, CLASS_SLOT } from './character-slots';
import { slotCandidates } from './slot-candidates';
import { slotRefusal } from './slot-offer';
import type { SlotContent } from './slot-offer';
import { BOOST_FIXTURES, boostFixtureId, CharacterBuilder, NO_FEATS, NO_LANGUAGES, NO_SKILLS, NO_SPELLS } from './testing';

const content: SlotContent = {
  lookup: lookupOf([]),
  namespaces: CORE_NAMESPACES,
  rootSlots: CHARACTER_ROOT_SLOTS,
  variantRoots: [],
  boosts: BOOST_FIXTURES,
  skills: NO_SKILLS,
  languages: NO_LANGUAGES,
  spells: NO_SPELLS,
  feats: NO_FEATS,
};

/** A dwarf (Constitution, Wisdom, a free boost; a Charisma flaw) farmhand fighter, with `picks` on top. */
function dwarf(picks: Readonly<Record<string, string>> = {}): CharacterDocument {
  const builder = new CharacterBuilder()
    .withAncestry(AncestryId.parse(boostFixtureId('ancestry:dwarf')))
    .picking(BACKGROUND_SLOT, boostFixtureId('background:farmhand'))
    .picking(CLASS_SLOT, boostFixtureId('class:fighter'));

  for (const [slot, selection] of Object.entries(picks)) {
    builder.picking(slot, selection);
  }

  return builder.build().document;
}

const ALTERNATE = { [ALTERNATE_BOOSTS_SLOT]: ALTERNATE_BOOSTS };

function ancestrySlots(document: CharacterDocument): Array<{ key: string; options: ReadonlyArray<Attribute> }> {
  return boostSlots(document, BOOST_FIXTURES)
    .filter((slot) => slot.source === 'ancestry')
    .map(({ key, options }) => ({ key: String(key), options }));
}

describe('alternate ancestry boosts', () => {
  test('are off unless taken: the ancestry gives its own boosts and flaws', () => {
    expect(usesAlternateBoosts(dwarf())).toBe(false);
    expect(ancestrySlots(dwarf()).map(({ key }) => key)).toEqual(['boost:1:ancestry:2']);
    expect(Number(attributeModifiers(dwarf(), BOOST_FIXTURES).toWire().cha)).toBe(-1);
  });

  test('give two free boosts in place of the ancestry’s, each offering every attribute', () => {
    const document = dwarf(ALTERNATE);

    expect(usesAlternateBoosts(document)).toBe(true);
    expect(ancestrySlots(document)).toEqual([
      { key: 'boost:1:ancestry:0', options: Object.values(Attribute) },
      { key: 'boost:1:ancestry:1', options: Object.values(Attribute) },
    ]);
  });

  test('take away the ancestry’s flaw and fixed boosts; the two picks count instead', () => {
    const before = attributeModifiers(dwarf(), BOOST_FIXTURES).toWire();
    // Plain numbers: the expected values are sums, not branded modifiers.
    const after: Readonly<Record<string, number>> = attributeModifiers(
      dwarf({ ...ALTERNATE, 'boost:1:ancestry:0': 'str', 'boost:1:ancestry:1': 'cha' }),
      BOOST_FIXTURES,
    ).toWire();

    expect(after).toEqual({
      ...before,
      str: before.str + 1,
      con: before.con - 1,
      wis: before.wis - 1,
      // The flaw is gone (+1) and the boost raises it (+1).
      cha: before.cha + 2,
    });
  });

  test('leave every attribute open to a voluntary flaw', () => {
    expect(flawSlots(dwarf(), BOOST_FIXTURES)).toHaveLength(5);
    expect(flawSlots(dwarf(ALTERNATE), BOOST_FIXTURES)).toHaveLength(6);
  });

  test('the two free boosts must raise different attributes', () => {
    const document = dwarf({ ...ALTERNATE, 'boost:1:ancestry:0': 'str' });

    expect(slotRefusal(document, content, { slot: 'boost:1:ancestry:1', selection: 'str' } as never)).toMatchObject({
      message: { key: 'character.validation.boostTaken' },
    });
    expect(slotRefusal(document, content, { slot: 'boost:1:ancestry:1', selection: 'dex' } as never)).toBeUndefined();
  });

  test('the marker slot takes only its one value, and is never filled for the character', () => {
    expect(slotRefusal(dwarf(), content, { slot: ALTERNATE_BOOSTS_SLOT, selection: ALTERNATE_BOOSTS } as never)).toBeUndefined();
    expect(slotRefusal(dwarf(), content, { slot: ALTERNATE_BOOSTS_SLOT, selection: 'str' } as never)).toMatchObject({
      message: { key: 'character.validation.selectionNotOffered' },
    });

    const listed = characterSlots(dwarf(ALTERNATE), content).find((slot) => slot.key === ALTERNATE_BOOSTS_SLOT);
    expect(listed).toBeDefined();
    expect(slotCandidates(dwarf(ALTERNATE), content, listed as CharacterSlot)).toEqual([]);
  });

  test('are listed when taken (filled), never as an open or hidden slot, and invalid with any other value', () => {
    expect(characterSlots(dwarf(), content).some((slot) => slot.key === ALTERNATE_BOOSTS_SLOT)).toBe(false);
    expect(characterSlots(dwarf(ALTERNATE), content).find((slot) => slot.key === ALTERNATE_BOOSTS_SLOT)).toStrictEqual(
      CharacterSlot.parse({
        status: SlotStatus.Filled,
        key: ALTERNATE_BOOSTS_SLOT,
        subject: { kind: 'alternate-boosts' },
        selection: ALTERNATE_BOOSTS,
      }),
    );
    expect(
      characterSlots(dwarf({ [ALTERNATE_BOOSTS_SLOT]: 'str' }), content).find((slot) => slot.key === ALTERNATE_BOOSTS_SLOT),
    ).toMatchObject({ status: SlotStatus.Invalid, reason: { key: 'rules.choices.invalid.notOffered' } });
  });
});
