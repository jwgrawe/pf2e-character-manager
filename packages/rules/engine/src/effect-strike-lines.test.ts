import { describe, expect, test } from 'bun:test';

import { ContentLevel, RollOption } from '@pioneer/rules/sdk';
import { predicateTable } from '@pioneer/rules/sdk/testing';

import { EffectChange, EffectMode, EffectStatusKind } from './effect-line';
import { summariseEffects } from './effect-summary';
import { entryOf, scopeOf, summary } from './testing/effect-summary-helpers';

const IN_FOREST = RollOption.parse('terrain:forest');

describe('summariseEffects', () => {
  describe('Strike', () => {
    test("the fist is a line with the fist's traits and damage", () => {
      const element = { key: 'Strike', fist: true };
      const lines = summary(['irori', [element]], [['irori', [element]]], EffectMode.Applying);

      expect(lines).toMatchObject([
        {
          change: EffectChange.Strike,
          fist: true,
          slug: 'fist',
          category: 'unarmed',
          traits: ['agile', 'finesse', 'nonlethal'],
          damage: { dice: 1, die: 'd4', damageType: 'bludgeoning' },
          status: { kind: EffectStatusKind.Applied },
        },
      ]);
    });

    test('an attack of its own is a line with its slug, category, damage and range', () => {
      const element = {
        key: 'Strike',
        slug: 'jaws',
        category: 'unarmed',
        traits: ['finesse'],
        damage: { dice: 1, die: 'd8', damageType: 'piercing' },
        range: 30,
      };

      const lines = summary(['maw', [element]], [], EffectMode.WouldApply);

      expect(lines).toMatchObject([
        {
          change: EffectChange.Strike,
          fist: false,
          slug: 'jaws',
          category: 'unarmed',
          traits: ['finesse'],
          damage: { dice: 1, die: 'd8', damageType: 'piercing' },
          range: 30,
          status: { kind: EffectStatusKind.Applied },
        },
      ]);
    });

    test('a Strike that depends on the situation is conditional', () => {
      const element = { key: 'Strike', fist: true, predicate: predicateTable([IN_FOREST]) };
      const lines = summary(['irori', [element]], [], EffectMode.WouldApply);

      expect(lines).toMatchObject([{ change: EffectChange.Strike, status: { kind: EffectStatusKind.Conditional } }]);
    });
  });

  describe('AdjustStrike', () => {
    test.each([
      { fields: { property: 'traits', mode: 'add', value: 'holy' }, value: 'holy' },
      { fields: { property: 'traits', mode: 'remove', value: 'versatile-p' }, value: 'versatile-p' },
      { fields: { property: 'materials', mode: 'add', value: 'silver' }, value: 'silver' },
      { fields: { property: 'property-runes', mode: 'add', value: 'ghost-touch' }, value: 'ghost-touch' },
      { fields: { property: 'reach', mode: 'add', value: 5 }, value: 5 },
      { fields: { property: 'range-increment', mode: 'override', value: 'floor(@item.level * 10)' }, value: 30 },
    ])('$fields.property $fields.mode is a line with its value', ({ fields, value }) => {
      const element = { key: 'AdjustStrike', ...fields };
      const entry = { ...entryOf('adjuster', [element]), level: ContentLevel.parse(3) };
      const lines = summariseEffects(scopeOf([]), entry, EffectMode.WouldApply);

      expect(lines).toMatchObject([
        {
          change: EffectChange.AdjustStrike,
          property: fields.property,
          mode: fields.mode,
          value,
          reach: 'all',
          status: { kind: EffectStatusKind.Applied },
        },
      ]);
    });

    test('which Strikes it reaches: filtered, or etched on a weapon', () => {
      const filtered = {
        key: 'AdjustStrike',
        property: 'traits',
        mode: 'add',
        value: 'holy',
        strikes: { nodes: ['item:ranged'], roots: [0] },
      };

      const etched = { key: 'AdjustStrike', property: 'traits', mode: 'add', value: 'holy', etched: true };
      const lines = summary(['rune', [filtered, etched]], [], EffectMode.WouldApply);

      expect(lines).toMatchObject([{ reach: 'some' }, { reach: 'etched' }]);
    });

    test('a formula the entry has no level for is a failed line', () => {
      const element = { key: 'AdjustStrike', property: 'reach', mode: 'add', value: '@item.level' };
      const lines = summary(['rune', [element]], [], EffectMode.WouldApply);

      expect(lines).toMatchObject([{ value: undefined, status: { kind: EffectStatusKind.Failed } }]);
    });

    test('an adjustment that depends on the situation is conditional', () => {
      const element = {
        key: 'AdjustStrike',
        property: 'traits',
        mode: 'add',
        value: 'holy',
        predicate: predicateTable([IN_FOREST]),
      };

      const lines = summary(['rune', [element]], [], EffectMode.WouldApply);

      expect(lines).toMatchObject([{ status: { kind: EffectStatusKind.Conditional } }]);
    });
  });
});
