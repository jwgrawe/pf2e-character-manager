import { describe, expect, test } from 'bun:test';

import { FormulaValue } from '@pioneer/rules/formula';
import { PredicateFacts } from '@pioneer/rules/predicate';
import { NumericItemProperty } from '@pioneer/rules/rule-elements';
import { DamageType, RichText, RollOption, RollOptionTail, Slug, Trait } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES, predicateTable } from '@pioneer/rules/sdk/testing';
import type { RuleJson } from '@pioneer/rules/sdk/testing';

import { alterItem } from './item-alterations';
import type { AlterableItem, AlteredItem } from './item-alterations';
import { inPlay } from './testing';

const facts = new PredicateFacts([RollOption.parse('self:effect:rage')], CORE_NAMESPACES);

function itemNumbers(pairs: ReadonlyArray<readonly [NumericItemProperty, number]>): AlterableItem['numbers'] {
  return new Map(pairs.map(([property, value]) => [property, FormulaValue.parse(value)]));
}

const STEEL_SHIELD: AlterableItem = {
  rollOptions: ['type:shield', 'trait:shield', 'slug:steel-shield', 'equipped'].map((option) =>
    RollOptionTail.parse(option),
  ),
  numbers: itemNumbers([
    [NumericItemProperty.Hardness, 5],
    [NumericItemProperty.HitPointsMax, 20],
    [NumericItemProperty.AcBonus, 2],
  ]),
  traits: [],
  damageType: undefined,
  materials: [],
  propertyRunes: [],
};

const LONGBOW: AlterableItem = {
  rollOptions: ['type:weapon', 'trait:propulsive', 'equipped'].map((option) => RollOptionTail.parse(option)),
  numbers: itemNumbers([[NumericItemProperty.RangeIncrement, 100]]),
  traits: [Trait.parse('propulsive')],
  damageType: DamageType.Piercing,
  materials: [],
  propertyRunes: [],
};

/** An item's number by property, as a plain number. */
function numberOf({ numbers }: AlteredItem, property: NumericItemProperty): number | undefined {
  return numbers.get(property);
}

const reachWeapons = { nodes: ['item:type:weapon'], roots: [0] };

/** An alteration of a weapon: the property, how it changes and to what. */
function alteration(property: string, mode: string, value: string): [RuleJson, string] {
  return [{ key: 'ItemAlteration', items: reachWeapons, property, mode, value }, 'x'];
}

/** A hardness alteration of shields that only holds while `predicate` does. */
function hardnessWhen(predicate: string): RuleJson {
  return {
    key: 'ItemAlteration',
    items: { nodes: ['item:trait:shield'], roots: [0] },
    property: 'hardness',
    mode: 'add',
    value: 2,
    predicate: predicateTable([predicate]),
  };
}

/** `item` after elements, each `[element, entry]`, in that order. */
function altered(item: AlterableItem, placed: ReadonlyArray<readonly [RuleJson, string]>): AlteredItem {
  const rules = placed.map(([element, entry], rule) => inPlay(element, entry, { rule }));

  return alterItem({ rules, facts }, item);
}

const reachShields = { nodes: ['item:trait:shield'], roots: [0] };

describe('alterItem: numbers', () => {
  test('add changes the number and names its origin', () => {
    const element = { key: 'ItemAlteration', items: reachShields, property: 'hardness', mode: 'add', value: 2 };

    const result = altered(STEEL_SHIELD, [[element, 'reinforcing']]);

    expect(numberOf(result, 'hardness')).toBe(7);
    expect(result.origins).toEqual([inPlay(element, 'reinforcing').origin]);
  });

  test.each([
    ['subtract', 2, 3],
    ['multiply', 2, 10],
    ['upgrade', 8, 8],
    ['upgrade', 3, 5],
    ['downgrade', 3, 3],
    ['override', 1, 1],
  ])('%s %d on hardness 5 gives %d', (mode, value, expected) => {
    const result = altered(STEEL_SHIELD, [
      [{ key: 'ItemAlteration', items: reachShields, property: 'hardness', mode, value }, 'x'],
    ]);

    expect(numberOf(result, 'hardness')).toBe(expected);
  });

  test('a number never goes below 0', () => {
    const result = altered(STEEL_SHIELD, [
      [{ key: 'ItemAlteration', items: reachShields, property: 'hardness', mode: 'subtract', value: 9 }, 'x'],
    ]);

    expect(numberOf(result, 'hardness')).toBe(0);
  });

  test('an item with no value takes one from upgrade, downgrade and override only', () => {
    const range = ['add', 'multiply', 'upgrade', 'downgrade', 'override'].map((mode) =>
      numberOf(
        altered(STEEL_SHIELD, [
          [{ key: 'ItemAlteration', items: reachShields, property: 'range-increment', mode, value: 30 }, 'x'],
        ]),
        'range-increment',
      ),
    );

    expect(range).toEqual([undefined, undefined, 30, 30, 30]);
  });

  test('a range increment is altered like any number', () => {
    const result = altered(LONGBOW, [
      [
        {
          key: 'ItemAlteration',
          items: { nodes: ['item:type:weapon'], roots: [0] },
          property: 'range-increment',
          mode: 'add',
          value: 20,
        },
        'x',
      ],
    ]);

    expect(numberOf(result, 'range-increment')).toBe(120);
  });

  test('a formula that needs the character has no value and changes nothing', () => {
    const result = altered(STEEL_SHIELD, [
      [{ key: 'ItemAlteration', items: reachShields, property: 'hardness', mode: 'add', value: '@level' }, 'x'],
    ]);

    expect(numberOf(result, 'hardness')).toBe(5);
    expect(result.origins).toEqual([]);
  });
});

describe('alterItem: which items and when', () => {
  test('an element reaches only the items its predicate over their roll options holds for', () => {
    const element = { key: 'ItemAlteration', items: reachShields, property: 'hardness', mode: 'add', value: 2 };

    expect(altered(LONGBOW, [[element, 'x']]).origins).toEqual([]);
    expect(altered(STEEL_SHIELD, [[element, 'x']]).origins).toHaveLength(1);
  });

  test("the element's own predicate reads the character", () => {
    const raging = altered(STEEL_SHIELD, [[hardnessWhen('self:effect:rage'), 'x']]);
    const calm = altered(STEEL_SHIELD, [[hardnessWhen('self:effect:calm'), 'x']]);

    expect(numberOf(raging, 'hardness')).toBe(7);
    expect(numberOf(calm, 'hardness')).toBe(5);
  });

  test('a predicate that depends on the situation changes nothing', () => {
    const result = altered(STEEL_SHIELD, [
      [
        {
          key: 'ItemAlteration',
          items: reachShields,
          property: 'hardness',
          mode: 'add',
          value: 2,
          predicate: { nodes: ['target:undead'], roots: [0] },
        },
        'x',
      ],
    ]);

    expect(numberOf(result, 'hardness')).toBe(5);
  });

  test('elements apply in the order found', () => {
    const result = altered(STEEL_SHIELD, [
      [{ key: 'ItemAlteration', items: reachShields, property: 'hardness', mode: 'multiply', value: 2 }, 'a'],
      [{ key: 'ItemAlteration', items: reachShields, property: 'hardness', mode: 'add', value: 1 }, 'b'],
    ]);

    expect(numberOf(result, 'hardness')).toBe(11);
    expect(result.origins).toHaveLength(2);
  });
});

describe('alterItem: traits, damage type, materials and runes', () => {
  test('traits are added and removed', () => {
    const added = altered(LONGBOW, [alteration('traits', 'add', 'agile')]);
    const removed = altered(LONGBOW, [alteration('traits', 'remove', 'propulsive')]);

    expect(added.traits).toEqual([Trait.parse('propulsive'), Trait.parse('agile')]);
    expect(removed.traits).toEqual([]);
  });

  test('adding a trait the item has, or removing one it lacks, changes nothing', () => {
    const result = altered(LONGBOW, [
      alteration('traits', 'add', 'propulsive'),
      alteration('traits', 'remove', 'agile'),
    ]);

    expect(result.traits).toBe(LONGBOW.traits);
    expect(result.origins).toEqual([]);
  });

  test('the damage type is overridden', () => {
    const result = altered(LONGBOW, [alteration('damage-type', 'override', 'fire')]);

    expect(result.damageType).toBe(DamageType.Fire);
  });

  test('materials and property runes are added and removed', () => {
    const result = altered(LONGBOW, [
      alteration('materials', 'add', 'cold-iron'),
      alteration('property-runes', 'add', 'flaming'),
      alteration('property-runes', 'add', 'shock'),
      alteration('property-runes', 'remove', 'flaming'),
    ]);

    expect(result.materials).toEqual([Slug.parse('cold-iron')]);
    expect(result.propertyRunes).toEqual([Slug.parse('shock')]);
  });
});

describe('alterItem: an action’s damage dice and description', () => {
  const BREATH: AlterableItem = {
    rollOptions: ['type:action', 'slug:dragon-breath-dragon-form'].map((option) => RollOptionTail.parse(option)),
    numbers: itemNumbers([[NumericItemProperty.DamageDice, 10]]),
    traits: [],
    damageType: undefined,
    materials: [],
    propertyRunes: [],
  };

  const reachBreath = { nodes: ['item:slug:dragon-breath-dragon-form'], roots: [0] };

  const extraDice = {
    key: 'ItemAlteration',
    items: reachBreath,
    property: 'damage-dice',
    mode: 'add',
    value: 'ternary(gte(@item.level, 8), 4, 0)',
  };

  test.each([
    [6, 10],
    [8, 14],
  ])('a formula of @item.level reads the rank the effect was cast at: rank %i gives %i dice', (rank, dice) => {
    const rules = [inPlay(extraDice, 'dragon-form', { itemLevel: rank })];

    expect(numberOf(alterItem({ rules, facts }, BREATH), 'damage-dice')).toBe(dice);
  });

  test('a formula of @item.level has no value for an element with no item level, so nothing changes', () => {
    const rules = [inPlay(extraDice, 'dragon-form')];

    expect(numberOf(alterItem({ rules, facts }, BREATH), 'damage-dice')).toBe(10);
  });

  test('a description override replaces the text', () => {
    const text = [{ type: 'paragraph', content: [{ type: 'text', text: 'You exhale fire.' }] }];

    const element = {
      key: 'ItemAlteration',
      items: reachBreath,
      property: 'description',
      mode: 'override',
      value: text,
    };

    const result = alterItem({ rules: [inPlay(element, 'dragon-form')], facts }, BREATH);

    expect(result.description).toEqual(RichText.parse(text));
  });

  test('a description added follows the text the action has', () => {
    const own = [{ type: 'paragraph', content: [{ type: 'text', text: 'You exhale fire.' }] }];
    const more = [{ type: 'paragraph', content: [{ type: 'text', text: 'The fire lingers.' }] }];

    const element = { key: 'ItemAlteration', items: reachBreath, property: 'description', mode: 'add', value: more };

    const result = alterItem(
      { rules: [inPlay(element, 'dragon-form')], facts },
      { ...BREATH, description: RichText.parse(own) },
    );

    expect(result.description).toEqual(RichText.parse([...own, ...more]));
  });

  test('a description added to an item whose text is not altered changes nothing', () => {
    const more = [{ type: 'paragraph', content: [{ type: 'text', text: 'The fire lingers.' }] }];
    const element = { key: 'ItemAlteration', items: reachBreath, property: 'description', mode: 'add', value: more };

    expect(alterItem({ rules: [inPlay(element, 'dragon-form')], facts }, BREATH).description).toBeUndefined();
  });

  test('a tag with a colon is a roll option of the item', () => {
    const element = {
      key: 'ItemAlteration',
      items: reachBreath,
      property: 'other-tags',
      mode: 'add',
      value: 'ancestral-spell:fleshwarp',
    };

    const result = alterItem({ rules: [inPlay(element, 'dragon-form')], facts }, BREATH);

    expect(result.rollOptions).toContain(RollOptionTail.parse('tag:ancestral-spell:fleshwarp'));
  });

  test('an alteration that reaches another action changes nothing', () => {
    const element = { ...extraDice, items: { nodes: ['item:slug:stand'], roots: [0] }, value: 4 };

    const result = alterItem({ rules: [inPlay(element, 'dragon-form')], facts }, BREATH);

    expect(numberOf(result, 'damage-dice')).toBe(10);
  });
});

describe('alterItem: a damage die of no size', () => {
  const FIST: AlterableItem = {
    rollOptions: ['type:weapon', 'category:unarmed', 'equipped'].map((option) => RollOptionTail.parse(option)),
    numbers: itemNumbers([[NumericItemProperty.DamageDiceFaces, 4]]),
    traits: [],
    damageType: DamageType.Bludgeoning,
    materials: [],
    propertyRunes: [],
  };
  const faces = (mode: string, value: number | string): RuleJson => ({
    key: 'ItemAlteration',
    items: reachWeapons,
    property: 'damage-dice-faces',
    mode,
    value,
  });

  test('an upgrade to a die size changes the die, with no problem', () => {
    const result = altered(FIST, [[faces('upgrade', 6), 'powerful-fist']]);

    expect(numberOf(result, NumericItemProperty.DamageDiceFaces)).toBe(6);
    expect(result.problems).toBeUndefined();
  });

  test('a result that is no die size keeps the die and is a problem naming the value and the element', () => {
    const element = faces('add', 3);
    const result = altered(FIST, [[element, 'odd-fist']]);

    expect(numberOf(result, NumericItemProperty.DamageDiceFaces)).toBe(4);
    expect(result.problems).toEqual([
      { property: NumericItemProperty.DamageDiceFaces, value: FormulaValue.parse(7), origin: inPlay(element, 'odd-fist').origin },
    ]);
  });

  test('a later alteration still applies, and each problem keeps its own origin', () => {
    const odd = faces('add', 3);
    const big = faces('multiply', 5);
    const result = altered(FIST, [
      [odd, 'odd-fist'],
      [big, 'huge-fist'],
      [faces('upgrade', 8), 'big-fist'],
    ]);

    expect(numberOf(result, NumericItemProperty.DamageDiceFaces)).toBe(8);
    expect(result.problems?.map(({ value, origin }) => [Number(value), origin?.entry])).toEqual([
      [7, inPlay(odd, 'odd-fist').origin.entry],
      [20, inPlay(big, 'huge-fist', { rule: 1 }).origin.entry],
    ]);
  });
});
