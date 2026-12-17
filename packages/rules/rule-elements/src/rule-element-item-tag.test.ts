import { describe, expect, test } from 'bun:test';

import { ItemTag } from './rule-element-item-alteration';

describe('ItemTag', () => {
  test.each(['shield', 'ancestral-spell:fleshwarp', 'a:b:c'])('%s is a tag', (tag) => {
    expect(ItemTag.safeParse(tag).success).toBe(true);
  });

  test.each(['', 'a::b', ':a', 'a:', 'A:b', 'a b'])('%j is not a tag', (tag) => {
    expect(ItemTag.safeParse(tag).success).toBe(false);
  });
});
