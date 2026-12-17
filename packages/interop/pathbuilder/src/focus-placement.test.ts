import { describe, expect, test } from 'bun:test';

import { slotContent } from '@pioneer/character/domain';
import type { CharacterDocument } from '@pioneer/character/domain';
import { CharacterBuilder } from '@pioneer/character/domain/testing';
import { ContentRegistry, SlotRank } from '@pioneer/rules/rule-elements';
import { ContentPackBuilder } from '@pioneer/rules/rule-elements/testing';
import { ContentId, ContentKind, ContentText } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES, predicateTable } from '@pioneer/rules/sdk/testing';
import type { JsonObject } from '@pioneer/rules/sdk/testing';

import { entryLookup } from './content-lookup';
import mordredFixture from './fixtures/mordred.json';
import { placeFocus } from './focus-placement';
import { ImportKind, PathbuilderName } from './import-kind';
import { readPathbuilderExport } from './read-pathbuilder-export';
import type { PathbuilderImport } from './read-pathbuilder-export';
import { SpellGapReason } from './spell-listing';
import type { SpellGap } from './spell-listing';

const read = readPathbuilderExport(mordredFixture);

if (!read.ok) {
  throw new Error('The Mordred fixture should be readable');
}

const mordred: PathbuilderImport = read.value;

const pack = new ContentPackBuilder().withId('focus-import');

pack
  .withSpell('lay-on-hands', { rank: 1, traditions: [], traits: ['focus'] })
  .withSpell('read-fate', { rank: 1, traditions: [], traits: ['focus'] })
  .withSpell('shield', { rank: 1, traditions: [], traits: ['cantrip', 'focus'] })
  .withSpell('vessel-a', { rank: 1, traditions: [], traits: ['focus'] })
  .withSpell('vessel-b', { rank: 1, traditions: [], traits: ['focus'] })
  .withSpell('puppet', { rank: 1, traditions: [], traits: ['focus'] })
  .withSpell('hex-a', { rank: 1, traditions: [], traits: ['cantrip', 'focus'] })
  .withSpell('hex-b', { rank: 1, traditions: [], traits: ['cantrip', 'focus'] })
  .withSpell('hex-c', { rank: 1, traditions: [], traits: ['cantrip', 'focus'] });

const spellId = (name: string): string => pack.idOf(ContentKind.Spell, name);

const knows = (spell: string, predicate: ReadonlyArray<JsonObject | string>): JsonObject => ({
  key: 'FocusSpells',
  entry: 'champion-focus',
  spells: [spellId(spell)],
  predicate: predicateTable(predicate),
});

pack
  .withClassFeature('devotion', {
    rules: [
      { key: 'SpellcastingEntry', slug: 'champion-focus', tradition: 'divine', attribute: 'cha', preparation: 'focus' },
      {
        key: 'ChoiceSet',
        flag: 'devotion',
        rollOption: 'devotion',
        choices: [
          { value: 'hands', label: 'Lay on Hands' },
          { value: 'fate', label: 'Read Fate' },
          { value: 'variant', label: 'Fated Variant' },
        ],
      },
      knows('lay-on-hands', ['devotion:hands']),
      knows('read-fate', [{ or: ['devotion:fate', 'devotion:variant'] }]),
      { key: 'FocusSpells', entry: 'champion-focus', spells: [spellId('shield')] },
    ],
  })
  .withClassFeature('attunement', {
    rules: [
      { key: 'SpellcastingEntry', slug: 'animist-focus', tradition: 'divine', attribute: 'cha', preparation: 'focus' },
      {
        key: 'ChoiceSet',
        flag: 'apparition-primary',
        rollOption: 'apparition-primary',
        choices: [
          { value: 'a', label: 'Apparition A' },
          { value: 'b', label: 'Apparition B' },
        ],
      },
      {
        key: 'FocusSpells',
        entry: 'animist-focus',
        spells: [spellId('vessel-a')],
        predicate: { nodes: ['apparition-primary:a'], roots: [0] },
      },
      {
        key: 'FocusSpells',
        entry: 'animist-focus',
        spells: [spellId('vessel-b')],
        predicate: { nodes: ['apparition-primary:b'], roots: [0] },
      },
    ],
  })
  // A witch: the patron opens the focus entry of its tradition and gives its own hex cantrip; another feature gives
  // every witch Patron's Puppet in that entry, whichever patron opened it.
  .withClassFeature('patron-a', {
    rules: [
      { key: 'SpellcastingEntry', slug: 'witch-focus', tradition: 'divine', attribute: 'cha', preparation: 'focus' },
      { key: 'FocusSpells', entry: 'witch-focus', spells: [spellId('hex-a')] },
    ],
  })
  .withClassFeature('patron-b', {
    rules: [
      { key: 'SpellcastingEntry', slug: 'witch-focus', tradition: 'divine', attribute: 'cha', preparation: 'focus' },
      { key: 'FocusSpells', entry: 'witch-focus', spells: [spellId('hex-b')] },
    ],
  })
  .withClassFeature('patron', {
    rules: [
      {
        key: 'ChoiceSet',
        flag: 'patron',
        choices: [
          { value: pack.idOf(ContentKind.ClassFeature, 'patron-a'), label: 'Patron A' },
          { value: pack.idOf(ContentKind.ClassFeature, 'patron-b'), label: 'Patron B' },
        ],
      },
      { key: 'GrantItem', item: { choice: 'patron' } },
    ],
  })
  .withClassFeature('hexes', {
    rules: [{ key: 'FocusSpells', entry: 'witch-focus', spells: [spellId('puppet')] }],
  })
  .withClass('witch', ['cha'], {
    rules: [
      { key: 'GrantItem', item: pack.idOf(ContentKind.ClassFeature, 'patron') },
      { key: 'GrantItem', item: pack.idOf(ContentKind.ClassFeature, 'hexes') },
    ],
  })
  .withClass('animist', ['cha'], {
    rules: [{ key: 'GrantItem', item: pack.idOf(ContentKind.ClassFeature, 'attunement') }],
  })
  .withClass('champion', ['str'], {
    rules: [{ key: 'GrantItem', item: pack.idOf(ContentKind.ClassFeature, 'devotion') }],
  })
  .withClass('wizard', ['int']);

const registry = new ContentRegistry();

registry.register(pack.build());

const slots = { ...slotContent(registry), namespaces: CORE_NAMESPACES };

const lookup = entryLookup({
  [ImportKind.Spell]: [
    ['lay-on-hands', 'Lay on Hands'],
    ['read-fate', 'Read Fate'],
    ['shield', 'Shield'],
    ['vessel-a', 'Vessel A'],
    ['vessel-b', 'Vessel B'],
    ['puppet', "Patron's Puppet"],
    ['hex-a', 'Hex A'],
    ['hex-b', 'Hex B'],
    ['hex-c', 'Hex C'],
  ].map(([slug, name]) => ({ id: ContentId.parse(spellId(slug ?? '')), name: ContentText.parse(name ?? '') })),
});

const content = { slots, lookup };

function character(className: string): CharacterDocument {
  return new CharacterBuilder().picking('class', pack.idOf(ContentKind.Class, className)).atLevel(5).build().document;
}

/** The export, listing these focus cantrips and spells for a tradition and attribute. */
function exporting(
  tradition: string,
  cantrips: ReadonlyArray<string>,
  spells: ReadonlyArray<string>,
): PathbuilderImport {
  return {
    ...mordred,
    reported: {
      ...mordred.reported,
      focus: { [tradition]: { cha: { focusCantrips: [...cantrips], focusSpells: [...spells] } } },
    },
  };
}

function gap(name: string, rank: SpellGap['rank'], reason: SpellGapReason): SpellGap {
  return { caster: PathbuilderName.parse('divine cha focus'), rank, name: PathbuilderName.parse(name), reason };
}

describe('placeFocus', () => {
  test('picks the feature choice whose option gives the focus spell the export lists', () => {
    const { choices, gaps } = placeFocus(character('champion'), content, exporting('divine', [], ['Read Fate']));

    expect(Object.values(choices).map(String)).toStrictEqual(['fate']);
    expect(gaps).toStrictEqual([]);
  });

  test('of two options that give the spell, picks the one the export names', () => {
    const named = {
      ...exporting('divine', [], ['Read Fate']),
      names: [{ kind: ImportKind.ClassFeature, name: PathbuilderName.parse('Fated Variant') }],
    };

    const { choices } = placeFocus(character('champion'), content, named);

    expect(Object.values(choices).map(String)).toStrictEqual(['variant']);
  });

  test('picks nothing when the focus entries already have what the export lists', () => {
    const { choices, gaps } = placeFocus(character('champion'), content, exporting('divine', ['Shield'], []));

    expect(choices).toStrictEqual({});
    expect(gaps).toStrictEqual([]);
  });

  test('a choice that holds one answer leaves the other spell not granted, at the rank every focus spell is cast at', () => {
    const { choices, gaps } = placeFocus(
      character('champion'),
      content,
      exporting('divine', [], ['Lay on Hands', 'Read Fate']),
    );

    expect(Object.values(choices).map(String)).toStrictEqual(['hands']);
    expect(gaps).toStrictEqual([gap('Read Fate', 3, SpellGapReason.NotGranted)]);
  });

  test('the vessel spell of an apparition that is not the primary is no gap', () => {
    const { choices, gaps } = placeFocus(
      character('animist'),
      content,
      exporting('divine', [], ['Vessel A', 'Vessel B']),
    );

    expect(Object.values(choices)).toHaveLength(1);
    expect(gaps).toStrictEqual([]);
  });

  test('a focus cantrip the entry lacks is listed as a cantrip', () => {
    const { gaps } = placeFocus(character('champion'), content, exporting('divine', ['Shield'], []));

    expect(gaps).toStrictEqual([]);
    const wizard = placeFocus(character('wizard'), content, exporting('divine', ['Shield'], []));
    expect(wizard.gaps).toStrictEqual([gap('Shield', SlotRank.Cantrip, SpellGapReason.NoEntry)]);
  });

  test('a tradition and attribute the character has no focus entry for is no-entry', () => {
    const { gaps } = placeFocus(character('champion'), content, exporting('occult', [], ['Read Fate']));

    expect(gaps).toStrictEqual([
      { ...gap('Read Fate', 3, SpellGapReason.NoEntry), caster: PathbuilderName.parse('occult cha focus') },
    ]);
  });
});

describe('placeFocus for a patron the content lacks', () => {
  test("picks the patron whose own hex cantrip the export lists, beside Patron's Puppet", () => {
    const { choices, gaps } = placeFocus(character('witch'), content, exporting('divine', ['Hex B'], ["Patron's Puppet"]));

    expect(Object.values(choices).map(String)).toStrictEqual([pack.idOf(ContentKind.ClassFeature, 'patron-b')]);
    expect(gaps).toStrictEqual([]);
  });

  test("an unloaded patron's hex leaves the patron unanswered, never a patron of the same tradition, and reports the gaps", () => {
    const { choices, gaps } = placeFocus(character('witch'), content, exporting('divine', ['Hex C'], ["Patron's Puppet"]));

    expect(choices).toStrictEqual({});
    expect(gaps).toStrictEqual([
      gap('Hex C', SlotRank.Cantrip, SpellGapReason.NoEntry),
      gap("Patron's Puppet", 3, SpellGapReason.NoEntry),
    ]);
  });

  test('the patron the export names is picked, though only the generic hex tells it', () => {
    const named = {
      ...exporting('divine', [], ["Patron's Puppet"]),
      names: [{ kind: ImportKind.ClassFeature, name: PathbuilderName.parse('Patron B') }],
    };

    const { choices, gaps } = placeFocus(character('witch'), content, named);

    expect(Object.values(choices).map(String)).toStrictEqual([pack.idOf(ContentKind.ClassFeature, 'patron-b')]);
    expect(gaps).toStrictEqual([]);
  });
});
