import { describe, expect, test } from 'bun:test';

import type { JsonValue } from '@pioneer/rules/core';
import { fieldIssues } from '@pioneer/shared/kernel';
import type { FieldIssue } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { RuleElement } from './rule-element';

function issues(value: JsonValue): ReadonlyArray<FieldIssue> {
  const result = RuleElement.safeParse(value);

  return result.success ? [] : fieldIssues(result.error.issues);
}

/** A bard's signature spells, the same gated on a level, and an entry whose every spell is one. */
const examples: Array<object> = [
  { key: 'SignatureSpells', entry: 'bard' },
  { key: 'SignatureSpells', entry: 'bard', predicate: { nodes: [{ gte: ['self:level', 3] }], roots: [0] } },
  { key: 'SignatureSpells', entry: 'animist-apparition', every: true },
];

describe('SignatureSpells element', () => {
  test.each(examples)('reads %o and encodes it back unchanged', (example) => {
    expect(z.encode(RuleElement, RuleElement.parse(example))).toStrictEqual(example);
  });

  test('names its entry, and nothing else', () => {
    expect(issues({ key: 'SignatureSpells' })).toMatchObject([{ path: ['entry'] }]);
    expect(issues({ key: 'SignatureSpells', entry: 'bard', rank: 1 })).not.toStrictEqual([]);
  });

  test('every is true or absent', () => {
    expect(issues({ key: 'SignatureSpells', entry: 'bard', every: false })).not.toStrictEqual([]);
  });
});
