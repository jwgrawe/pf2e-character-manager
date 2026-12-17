import { describe, expect, test } from 'bun:test';

import type { JsonValue } from '@pioneer/rules/core';
import { RulesMessage } from '@pioneer/rules/core';
import { fieldIssues } from '@pioneer/shared/kernel';
import type { FieldIssue } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { RuleElement } from './rule-element';

function issues(value: JsonValue): ReadonlyArray<FieldIssue> {
  const result = RuleElement.safeParse(value);

  return result.success ? [] : fieldIssues(result.error.issues);
}

const BREATHE_FROST = '91b9a849-9a3e-59ae-acb5-62d3851a8691';
const MIND_READING = '2f6a1d0c-7b3e-5c94-8e21-4a9d6f0b3c7e';

/** A homebrew spell for the wizard's spellbook, and two spells for every arcane entry once a choice is made. */
const examples: Array<object> = [
  { key: 'ListSpells', entry: 'wizard', spells: [BREATHE_FROST] },
  {
    key: 'ListSpells',
    tradition: 'arcane',
    spells: [BREATHE_FROST, MIND_READING],
    predicate: { nodes: ['feat:frostbreath-lineage'], roots: [0] },
  },
];

describe('ListSpells element', () => {
  test.each(examples)('reads %o and encodes it back unchanged', (example) => {
    expect(z.encode(RuleElement, RuleElement.parse(example))).toStrictEqual(example);
  });

  test('names its entry or a tradition, never both and never neither', () => {
    const target = { message: { key: RulesMessage.ListSpellsTarget }, path: ['entry'] };

    expect(issues({ key: 'ListSpells', spells: [BREATHE_FROST] })).toMatchObject([target]);
    expect(issues({ key: 'ListSpells', entry: 'wizard', tradition: 'arcane', spells: [BREATHE_FROST] })).toMatchObject(
      [target],
    );
  });

  test('names at least one spell, each once, by id', () => {
    expect(issues({ key: 'ListSpells', entry: 'wizard', spells: [] })).toMatchObject([{ path: ['spells'] }]);
    expect(issues({ key: 'ListSpells', entry: 'wizard', spells: [BREATHE_FROST, BREATHE_FROST] })).not.toStrictEqual(
      [],
    );
    expect(issues({ key: 'ListSpells', entry: 'wizard', spells: ['spell:breathe-frost'] })).not.toStrictEqual([]);
  });
});
