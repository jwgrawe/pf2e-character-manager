import { describe, expect, test } from 'bun:test';

import { addItem, EMPTY_INVENTORY, InventoryItemId, investItem, ItemQuantity } from './inventory';
import type { Inventory } from './inventory';
import { InvestedCount } from './item-carry';
import { reinvest } from './reinvest';
import { ItemFixture, itemFixtureId } from './testing';

const first = InventoryItemId.parse('11111111-1111-4111-8111-111111111111');
const second = InventoryItemId.parse('22222222-2222-4222-8222-222222222222');
const third = InventoryItemId.parse('33333333-3333-4333-8333-333333333333');
const stranger = InventoryItemId.parse('44444444-4444-4444-8444-444444444444');
const two = InvestedCount.parse(2);

/** Three ropes, the first invested. */
function ropes(): Inventory {
  let held = EMPTY_INVENTORY;

  for (const id of [first, second, third]) {
    held = addItem(held, {
      id,
      item: itemFixtureId(ItemFixture.Rope),
      quantity: ItemQuantity.parse(1),
      container: undefined,
    });
  }

  return investItem(held, first, true);
}

function investedIn(inventory: Inventory): ReadonlyArray<InventoryItemId> {
  return inventory.items.filter(({ invested }) => invested === true).map(({ id }) => id);
}

describe('reinvest', () => {
  test.each([
    { name: 'swaps an item for another', wanted: [second], off: [first], on: [second], now: [second] },
    { name: 'adds an item to the invested', wanted: [first, third], off: [], on: [third], now: [first, third] },
    { name: 'takes every item off', wanted: [], off: [first], on: [], now: [] },
    { name: 'changes nothing for the same set', wanted: [first], off: [], on: [], now: [first] },
  ])('$name', ({ wanted, off, on, now }) => {
    const outcome = reinvest(ropes(), wanted, two);

    expect(outcome).toMatchObject({ reinvestment: { off, on } });
    expect('reinvestment' in outcome && investedIn(outcome.reinvestment.inventory)).toStrictEqual(now);
  });

  test.each([
    {
      name: 'an item the inventory does not hold',
      wanted: [stranger],
      refusal: { item: stranger, message: { key: 'character.validation.investedItemNotHeld' } },
    },
    {
      name: 'an item named twice',
      wanted: [second, second],
      refusal: { item: second, message: { key: 'character.validation.investedItemRepeated' } },
    },
    {
      name: 'more items than the limit',
      wanted: [first, second, third],
      refusal: { item: undefined, message: { key: 'character.validation.investmentFull', params: { maximum: 2 } } },
    },
  ])('refuses $name', ({ wanted, refusal }) => {
    expect(reinvest(ropes(), wanted, two)).toStrictEqual({ refusal });
  });
});
