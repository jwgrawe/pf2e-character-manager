import { describe, expect, test } from 'bun:test';

import { rewriteReferences } from './rewrite-references';
import type { Stored } from './rewrite-references';

describe('rewriteReferences in spellbooks', () => {
  test('names every spell a spellbook lists, entry by entry', () => {
    const document = {
      build: { choices: {}, spellAccess: [], spellbooks: { wizard: ['spell-a', 'spell-b'], magus: [] } },
    };

    const rewritten = rewriteReferences(document, (value: Stored) => (typeof value === 'string' ? `ref(${value})` : value));

    expect(rewritten).toStrictEqual({
      build: {
        choices: {},
        spellAccess: [],
        spellbooks: { wizard: ['ref(spell-a)', 'ref(spell-b)'], magus: [] },
      },
    });
  });
});
