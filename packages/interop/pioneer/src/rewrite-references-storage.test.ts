import { describe, expect, test } from 'bun:test';

import { rewriteReferences } from './rewrite-references';
import type { Stored } from './rewrite-references';

describe('rewriteReferences in storage locations', () => {
  test('names the items and property runes kept in a storage location, as it does carried ones', () => {
    const document = {
      inventory: { items: [{ id: 'line-1', item: 'carried-sword' }] },
      storage: [
        {
          id: 'house',
          name: 'House in Absalom',
          inventory: { items: [{ id: 'line-2', item: 'stored-armor', runes: { property: ['rune-a'] } }], coins: { gp: 3 } },
        },
      ],
    };

    const rewritten = rewriteReferences(document, (value: Stored) => (typeof value === 'string' ? `ref(${value})` : value));

    expect(rewritten).toStrictEqual({
      inventory: { items: [{ id: 'line-1', item: 'ref(carried-sword)' }] },
      storage: [
        {
          id: 'house',
          name: 'House in Absalom',
          inventory: { items: [{ id: 'line-2', item: 'ref(stored-armor)', runes: { property: ['ref(rune-a)'] } }], coins: { gp: 3 } },
        },
      ],
    });
  });
});
