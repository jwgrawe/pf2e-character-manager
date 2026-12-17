import { describe, expect, test } from 'bun:test';

import { PredicateFacts } from '@pioneer/rules/predicate';
import { RollOptionTail } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES } from '@pioneer/rules/sdk/testing';
import type { RuleJson } from '@pioneer/rules/sdk/testing';

import { martialSelectorsOf } from './martial-proficiencies';
import { inPlay } from './testing';

const FIREARMS: RuleJson = {
  key: 'MartialProficiency',
  slug: 'martial-firearms',
  definition: { nodes: ['item:category:martial', 'item:group:firearm'], roots: [0, 1] },
  sameAs: 'simple',
};

function selectorsOf(elements: ReadonlyArray<RuleJson>, options: ReadonlyArray<string>): ReadonlyArray<string> {
  const rules = elements.map((element, rule) => inPlay(element, 'gunslinger', { rule }));

  return martialSelectorsOf(
    { rules, facts: new PredicateFacts([], CORE_NAMESPACES) },
    options.map((option) => RollOptionTail.parse(option)),
  );
}

describe('martialSelectorsOf', () => {
  test('a weapon whose roll options satisfy the definition reads the proficiency, and one that does not does not', () => {
    expect(selectorsOf([FIREARMS], ['category:martial', 'group:firearm'])).toEqual(['attack:martial-firearms']);
    expect(selectorsOf([FIREARMS], ['category:martial', 'group:sword'])).toEqual([]);
  });

  test('a proficiency for armour, or whose own predicate fails, covers no weapon', () => {
    const options = ['category:martial', 'group:firearm'];

    expect(selectorsOf([{ ...FIREARMS, kind: 'defense' }], options)).toEqual([]);
    expect(selectorsOf([{ ...FIREARMS, predicate: { nodes: ['class:other'], roots: [0] } }], options)).toEqual([]);
  });
});
