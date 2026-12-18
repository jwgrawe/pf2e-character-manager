import { describe, expect, test } from 'bun:test';

import { itemFacts } from './item-facts';

describe('itemFacts', () => {
  test('a weapon shows its price, Bulk, hands and stat line', () => {
    const facts = itemFacts({
      price: { coins: { gp: 8 } },
      bulk: 2,
      category: 'martial',
      group: 'crossbow',
      damage: { dice: 1, die: 'd10', damageType: 'piercing' },
      range: 110,
      reload: 1,
      usage: { type: 'held', hands: 'two' },
    });

    expect(facts).toStrictEqual([
      { label: 'Price', value: '8 gp' },
      { label: 'Bulk', value: '2' },
      { label: 'Hands', value: '2' },
      { label: 'Category', value: 'Martial' },
      { label: 'Group', value: 'Crossbow' },
      { label: 'Damage', value: '1d10 piercing' },
      { label: 'Range', value: '110 feet' },
      { label: 'Reload', value: '1' },
    ]);
  });

  test('ammunition is priced and weighed per bundle; a shield shows hardness and Hit Points', () => {
    expect(itemFacts({ price: { coins: { sp: 1 }, per: 10 }, bulk: 'light', bulkPer: 10 })).toStrictEqual([
      { label: 'Price', value: '1 sp for 10' },
      { label: 'Bulk', value: 'L per 10' },
    ]);
    expect(itemFacts({ acBonus: 1, hardness: 3, hitPoints: 6 })).toStrictEqual([
      { label: 'AC bonus', value: '+1' },
      { label: 'Hardness', value: '3' },
      { label: 'Hit Points', value: '6' },
    ]);
  });

  test('anything absent or malformed is left out', () => {
    expect(itemFacts({ price: 'free', bulk: null, usage: 'held' })).toStrictEqual([]);
  });
});
