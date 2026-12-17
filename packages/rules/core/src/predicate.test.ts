import { describe, expect, test } from 'bun:test';

import { fieldIssues, message, ValidationMessage } from '@pioneer/shared/kernel';
import type { FieldIssue } from '@pioneer/shared/kernel';
import * as z from 'zod';

import type { JsonValue } from './json-bounds';
import { RulesMessage } from './messages';
import { Predicate, PREDICATE_DEPTH_MAX, PredicateStatement } from './predicate';
import type { PredicateTableJson, TableJson } from './predicate-table';
import { RollOption } from './roll-option';
import { Domain, Selector } from './selector';

function issues(schema: z.ZodType, value: JsonValue): ReadonlyArray<FieldIssue> {
  const result = schema.safeParse(value);

  return result.success ? [] : fieldIssues(result.error.issues);
}

/** `depth` negations of one roll option, as a table: the nodes name the one before them. */
function notTable(depth: number): PredicateTableJson {
  const nodes: Array<TableJson> = ['self:condition:frightened'];

  for (let level = 0; level < depth; level += 1) {
    nodes.push({ not: level });
  }

  return { nodes, roots: [depth] };
}

const keyFormat = message(RulesMessage.KeyFormat);
const rollOptionFormat = message(RulesMessage.RollOptionFormat);

describe('Selector and Domain', () => {
  test.each(['ac', 'perception', 'save:fortitude', 'skill:athletics', 'speed:land', 'skill-check', 'class-dc'])(
    'accepts %s',
    (value) => {
      expect(Selector.safeParse(value).success).toBe(true);
      expect(Domain.safeParse(value).success).toBe(true);
    },
  );

  test.each(['', 'AC', 'save::fortitude', ':ac', 'ac:', 'ac-', 'skill athletics', 'dex_based'])(
    'rejects %p with a localised format message',
    (value) => {
      expect(issues(Selector, value)).toStrictEqual([{ path: [], message: keyFormat }]);
    },
  );
});

describe('RollOption', () => {
  test.each(['self:condition:frightened', 'item:trait:agile', 'terrain:forest', 'self:level:5'])(
    'accepts %s',
    (value) => {
      expect(RollOption.safeParse(value).success).toBe(true);
    },
  );

  test.each(['frightened', 'Self:condition', 'self::x', 'self:', 'self:condition:frightened:'])(
    'rejects %p: it needs a namespace and words',
    (value) => {
      expect(issues(RollOption, value)).toStrictEqual([{ path: [], message: rollOptionFormat }]);
    },
  );
});

describe('Predicate', () => {
  test('reads nested statements into the tree Foundry spells', () => {
    const table = {
      nodes: ['self:effect:rage', 'item:trait:ranged', 'item:category:unarmed', { nor: [1, 2] }, { and: [0, 3] }],
      roots: [4],
    };

    const parsed: unknown = Predicate.parse(table);
    expect(parsed).toStrictEqual([
      { and: ['self:effect:rage', { nor: ['item:trait:ranged', 'item:category:unarmed'] }] },
    ]);
  });

  test.each([
    ['a roll option', { nodes: ['a:b'], roots: [0] }, ['a:b']],
    ['a comparison', { nodes: [{ gte: ['self:level', 5] }], roots: [0] }, [{ gte: ['self:level', 5] }]],
    ['two roots', { nodes: ['a:b', 'c:d'], roots: [0, 1] }, ['a:b', 'c:d']],
    ['a negation', { nodes: ['a:b', { not: 0 }], roots: [1] }, [{ not: 'a:b' }]],
    [
      'a conditional',
      // oxlint-disable-next-line unicorn/no-thenable -- the conditional is { if, then } (ADR-0002); then is a statement, never a function
      { nodes: ['a:b', 'c:d', { if: 0, then: 1 }], roots: [2] },
      // oxlint-disable-next-line unicorn/no-thenable -- the conditional is { if, then } (ADR-0002); then is a statement, never a function
      [{ if: 'a:b', then: 'c:d' }],
    ],
    ['an empty predicate', { nodes: [], roots: [] }, []],
  ])('reads %s', (_name, table, tree) => {
    const parsed: unknown = Predicate.parse(table);
    expect(parsed).toStrictEqual(tree);
  });

  test('encodes back to the same table', () => {
    const table = { nodes: ['a:b', 'c:d', { not: 1 }, { gte: ['self:level', 5] }], roots: [0, 2, 3] };
    const encoded: unknown = z.encode(Predicate, Predicate.parse(table));
    expect(encoded).toStrictEqual(table);
  });

  test('a tree is not a table', () => {
    expect(Predicate.safeParse(['a:b']).success).toBe(false);
  });

  test('points at the node no form matches', () => {
    expect(issues(Predicate, { nodes: ['a:b', { xand: [0] }], roots: [0, 1] })).toStrictEqual([
      { path: ['nodes', 1], message: message(ValidationMessage.NoMatch) },
    ]);
  });

  test('points at an unknown key beside a known operator', () => {
    expect(issues(Predicate, { nodes: ['a:b', { and: [0], label: 'x' }], roots: [1] })).toStrictEqual([
      {
        path: ['nodes', 1, 'label'],
        message: message(ValidationMessage.UnrecognizedKeys, { count: 1, keys: 'label' }),
      },
    ]);
  });

  test('points at a roll option in the wrong format', () => {
    expect(issues(Predicate, { nodes: ['Bad'], roots: [0] })).toStrictEqual([
      { path: ['nodes', 0], message: rollOptionFormat },
    ]);
  });

  test.each([
    ['a node that names itself', { nodes: [{ not: 0 }], roots: [0] }],
    ['a node that names a later one', { nodes: [{ not: 1 }, 'a:b'], roots: [0] }],
    ['a node that names one past the end', { nodes: [{ not: 5 }], roots: [0] }],
    ['a node used twice', { nodes: ['a:b', { and: [0, 0] }], roots: [1] }],
    ['a node used by two parents', { nodes: ['a:b', { not: 0 }, { not: 0 }], roots: [1, 2] }],
    ['a node nothing uses', { nodes: ['a:b', 'c:d'], roots: [0] }],
    ['a root past the end', { nodes: ['a:b'], roots: [3] }],
    ['a root that is also a child', { nodes: ['a:b', { not: 0 }], roots: [0, 1] }],
    ['a root listed twice', { nodes: ['a:b'], roots: [0, 0] }],
  ])('rejects %s', (_name, table) => {
    expect(issues(Predicate, table)).toStrictEqual([{ path: [], message: message(RulesMessage.PredicateTable) }]);
  });

  test('rejects nesting past the limit', () => {
    // Each `not` adds one object; the predicate array is one more level.
    expect(Predicate.safeParse(notTable(PREDICATE_DEPTH_MAX - 1)).success).toBe(true);
    expect(issues(Predicate, notTable(PREDICATE_DEPTH_MAX))).toStrictEqual([
      { path: [], message: message(RulesMessage.PredicateTooDeep, { maximum: PREDICATE_DEPTH_MAX }) },
    ]);
  });

  test('a very deep table is rejected, not a stack overflow', () => {
    expect(Predicate.safeParse(notTable(100_000)).success).toBe(false);
  });
});

describe('PredicateStatement', () => {
  test('reads one root into one statement', () => {
    const parsed: unknown = PredicateStatement.parse({ nodes: ['a:b', { not: 0 }], roots: [1] });
    expect(parsed).toStrictEqual({ not: 'a:b' });
  });

  test('encodes a statement to a one-root table', () => {
    const encoded: unknown = z.encode(PredicateStatement, PredicateStatement.parse({ nodes: ['a:b'], roots: [0] }));
    expect(encoded).toStrictEqual({ nodes: ['a:b'], roots: [0] });
  });

  test.each([
    ['no root', { nodes: [], roots: [] }],
    ['two roots', { nodes: ['a:b', 'c:d'], roots: [0, 1] }],
  ])('rejects %s', (_name, table) => {
    expect(PredicateStatement.safeParse(table).success).toBe(false);
  });

  test('has the same depth guard as a whole predicate', () => {
    expect(issues(PredicateStatement, notTable(100_000))).toStrictEqual([
      { path: [], message: message(RulesMessage.PredicateTooDeep, { maximum: PREDICATE_DEPTH_MAX }) },
    ]);
  });
});
