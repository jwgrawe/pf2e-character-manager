import { describe, expect, test } from 'bun:test';

import { BatchRefusal, batchRefusal } from './crafting';
import { ItemQuantity } from './inventory';

describe('batchRefusal', () => {
  test.each([
    { name: 'one of an item sold singly', batch: 1, quantity: 1, expected: undefined },
    { name: 'two of an item sold singly', batch: 1, quantity: 2, expected: BatchRefusal.NotBatch },
    { name: 'one batch', batch: 10, quantity: 10, expected: undefined },
    { name: 'three batches', batch: 10, quantity: 30, expected: undefined },
    { name: 'a part of a batch', batch: 10, quantity: 5, expected: BatchRefusal.Size },
    { name: 'a batch and a half', batch: 10, quantity: 15, expected: BatchRefusal.Size },
    { name: 'a single item of a batch', batch: 10, quantity: 1, expected: BatchRefusal.Size },
  ])('$name', ({ batch, quantity, expected }) => {
    expect(batchRefusal(ItemQuantity.parse(batch), ItemQuantity.parse(quantity))).toBe(expected);
  });
});
