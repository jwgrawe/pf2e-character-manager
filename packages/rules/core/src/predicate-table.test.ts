import { describe, expect, test } from 'bun:test';

import { tabledRule } from './predicate-table';

const FOREST = { nodes: ['terrain:forest'], roots: [0] };

describe('tabledRule', () => {
  test.each([
    [
      'a predicate slot',
      { key: 'FlatModifier', predicate: ['terrain:forest'] },
      { key: 'FlatModifier', predicate: FOREST },
    ],
    [
      'a slot nested in a choice',
      { key: 'ChoiceSet', choices: [{ value: 'a', predicate: ['terrain:forest'] }] },
      { key: 'ChoiceSet', choices: [{ value: 'a', predicate: FOREST }] },
    ],
    [
      'items of an item alteration',
      { key: 'ItemAlteration', items: ['terrain:forest'] },
      { key: 'ItemAlteration', items: FOREST },
    ],
    [
      'items of any other rule, a plain list',
      { key: 'GrantItem', items: ['terrain:forest'] },
      { key: 'GrantItem', items: ['terrain:forest'] },
    ],
    [
      'strikes of a strike adjustment',
      { key: 'AdjustStrike', strikes: ['terrain:forest'] },
      { key: 'AdjustStrike', strikes: FOREST },
    ],
    [
      'strikes of a battle form, not a predicate',
      { key: 'BattleForm', strikes: ['terrain:forest'] },
      { key: 'BattleForm', strikes: ['terrain:forest'] },
    ],
    [
      'rich text under requirements',
      { requirements: [{ type: 'paragraph' }] },
      { requirements: [{ type: 'paragraph' }] },
    ],
    [
      'a statement that is not one',
      { predicate: [{ and: ['a:b'], or: ['c:d'] }] },
      { predicate: [{ and: ['a:b'], or: ['c:d'] }] },
    ],
    ['an empty predicate', { predicate: [] }, { predicate: { nodes: [], roots: [] } }],
  ])('%s', (_name, rule, tabled) => {
    const result: unknown = tabledRule(rule);

    expect(result).toStrictEqual(tabled);
  });
});
