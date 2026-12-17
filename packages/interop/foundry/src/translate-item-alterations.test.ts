import { describe, expect, test } from 'bun:test';

import { RuleElementKey } from '@pioneer/rules/rule-elements';
import { ContentId } from '@pioneer/rules/sdk';

import type { Fields } from './translate-choice-reads';
import { translateRules } from './translate-rules';
import type { RuleTranslation } from './translate-rules';

const ENTRY = ContentId.parse('00000000-0000-5000-8000-000000000000');
const EMBED = '@Embed[Compendium.pf2e.classfeatures.Item.84GDSAXaMKMTg2IT inline]';

function translated(raw: Fields): RuleTranslation {
  return translateRules(ENTRY, [raw], { lang: {}, values: { item: 'Oath of the Avenger' } });
}

/** An ItemAlteration that adds, unless the fields say otherwise. */
function alteration(fields: Fields): Fields {
  return { key: RuleElementKey.ItemAlteration, mode: 'add', ...fields };
}

/** An ItemAlteration as the translation writes it: the fields, under their key. */
function alterationOf(fields: Fields): Fields {
  return { key: RuleElementKey.ItemAlteration, ...fields };
}

/** The rules of a translation that left nothing behind, widened so toEqual takes partial expected literals. */
function rulesOf(raw: Fields): ReadonlyArray<unknown> {
  const { rules, untranslated } = translated(raw);

  expect(untranslated).toEqual([]);

  // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
  return rules;
}

interface Counts {
  readonly rules: number;
  readonly untranslated: number;
}

/** What a translation made and left behind, as counts. */
function counts(raw: Fields): Counts {
  const { rules, untranslated } = translated(raw);

  return { rules: rules.length, untranslated: untranslated.length };
}

const KEPT = { rules: 0, untranslated: 1 };

describe('ItemAlteration from Foundry', () => {
  test('an item type and the item statements of the predicate are the items it reaches', () => {
    const rules = rulesOf(
      alteration({
        itemType: 'spell',
        predicate: ['item:slug:lay-on-hands', 'oath-of-the-avenger'],
        property: 'traits',
        value: 'spirit',
      }),
    );

    expect(rules).toEqual([
      alterationOf({
        items: ['item:type:spell', 'item:slug:lay-on-hands'],
        mode: 'add',
        predicate: ['option:oath-of-the-avenger'],
        property: 'traits',
        value: 'spirit',
      }),
    ]);
  });

  test('a trait removed and a number added', () => {
    const removed = rulesOf(alteration({ itemType: 'spell', mode: 'remove', property: 'traits', value: 'vitality' }));

    const hardness = rulesOf(
      alteration({ itemType: 'shield', predicate: ['item:equipped'], property: 'hardness', value: 5 }),
    );

    expect(removed).toHaveLength(1);
    expect(hardness).toEqual([
      alterationOf({ items: ['item:type:shield', 'item:equipped'], mode: 'add', property: 'hardness', value: 5 }),
    ]);
  });

  test.each([
    ['the item that holds it', { itemId: '{item|id}', property: 'traits', value: 'reach' }],
    ['a property with no number (a recovery DC)', { itemType: 'feat', property: 'pd-recovery-dc', value: 10 }],
    ['a value from a pick', { itemType: 'weapon', property: 'traits', value: '{actor|class.slug}' }],
  ])('an alteration of %s stays', (_case, fields) => {
    expect(counts(alteration(fields))).toEqual(KEPT);
  });
});

describe('ItemAlteration of other-tags from Foundry', () => {
  test.each(['add', 'remove'])('a tag %sed on the weapons it reaches is translated', (mode) => {
    const rules = rulesOf(
      alteration({
        itemType: 'weapon',
        mode,
        predicate: ['item:slug:longsword'],
        property: 'other-tags',
        value: 'starlit-sentinel-weapon',
      }),
    );

    expect(rules).toEqual([
      alterationOf({
        items: ['item:type:weapon', 'item:slug:longsword'],
        mode,
        property: 'other-tags',
        value: 'starlit-sentinel-weapon',
      }),
    ]);
  });
});

describe('ItemAlteration of other properties from Foundry', () => {
  test('a tag named after what it belongs to keeps its colon', () => {
    const rules = rulesOf(
      alteration({
        itemType: 'spell',
        predicate: ['item:slug:mindlink', 'spellcasting:innate'],
        property: 'other-tags',
        value: 'ancestral-spell:fleshwarp',
      }),
    );

    expect(rules).toEqual([expect.objectContaining({ property: 'other-tags', value: 'ancestral-spell:fleshwarp' })]);
  });

  test.each([
    ['runes-potency', 'potency'],
    ['runes-striking', 'striking'],
    ['runes-resilient', 'resilient'],
  ])('%s upgrades the item number %s on the items it reaches', (property, number) => {
    const rules = rulesOf(
      alteration({
        itemType: 'weapon',
        mode: 'upgrade',
        predicate: ['item:slug:lions-head'],
        property,
        value: 1,
      }),
    );

    expect(rules).toEqual([
      alterationOf({
        items: ['item:type:weapon', 'item:slug:lions-head'],
        mode: 'upgrade',
        property: number,
        value: 1,
      }),
    ]);
  });

  test('a rune grade of an item picked by the player stays', () => {
    const left = counts(
      alteration({
        itemId: '{item|flags.system.rulesSelections.item}',
        mode: 'upgrade',
        property: 'runes-potency',
        value: 1,
      }),
    );

    expect(left).toEqual(KEPT);
  });

  test('the size of an area is a number of the spells it reaches', () => {
    const rules = rulesOf(
      alteration({
        itemType: 'spell',
        predicate: ['item:rank:1', 'wand-of-widening', { or: ['item:area:type:cone', 'item:area:type:line'] }],
        property: 'area-size',
        value: 5,
      }),
    );

    expect(rules).toEqual([
      expect.objectContaining({ property: 'area-size', mode: 'add', value: 5, predicate: ['option:wand-of-widening'] }),
    ]);
  });

  test('a description added is its text blocks as rich text, in order', () => {
    const rules = rulesOf(
      alteration({
        itemType: 'feat',
        predicate: ['item:slug:nanite-surge'],
        property: 'description',
        value: [{ text: 'First.' }, { text: 'Second.' }],
      }),
    );

    expect(rules).toEqual([
      expect.objectContaining({ mode: 'add', property: 'description', value: [expect.anything(), expect.anything()] }),
    ]);
  });

  test.each([
    ['holds only an embed', 'equipment', [{ text: EMBED }]],
    [
      'is an embed-only block beside a plain one, so no text is lost',
      'equipment',
      [{ text: 'More.' }, { text: EMBED }],
    ],
    [
      'has a predicate or a divider',
      'feat',
      [
        { predicate: ['bard'], text: 'More.' },
        { divider: true, text: 'More.' },
      ],
    ],
  ])('a description block that %s stays', (_case, itemType, value) => {
    expect(counts(alteration({ itemType, property: 'description', value }))).toEqual(KEPT);
  });
});
