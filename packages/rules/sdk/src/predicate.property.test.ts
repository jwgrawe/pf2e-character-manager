import { describe, expect, test } from 'bun:test';

import {
  Domain,
  Origin,
  Predicate,
  PREDICATE_DEPTH_MAX,
  PredicateStatement,
  RollOption,
  Selector,
  SlotKey,
  SourceRef,
} from '@pioneer/rules/core';
import type { PredicateTableJson, TableJson } from '@pioneer/rules/core';
import { assert, constantFrom, integer, jsonValue, property, string } from 'fast-check';
import * as z from 'zod';

import { keyPathText, predicateStatementJson, predicateTable, predicateTreeJson, rollOptionText } from './testing';
import type { JsonObject } from './testing';

const OPERATORS: ReadonlySet<string> = new Set([
  'and',
  'or',
  'xor',
  'nand',
  'nor',
  'iff',
  'not',
  'if',
  'then',
  'eq',
  'gt',
  'gte',
  'lt',
  'lte',
]);

const SCHEMAS = [Predicate, PredicateStatement, Selector, Domain, SlotKey, RollOption, SourceRef, Origin];

/** `depth` negations of one roll option, as a table: each node names the one before it. */
function negations(depth: number): PredicateTableJson {
  const nodes: Array<TableJson> = ['a:b'];

  for (let level = 0; level < depth; level += 1) {
    nodes.push({ not: level });
  }

  return { nodes, roots: [depth] };
}

describe('rules schemas (properties)', () => {
  test('generated key paths are valid selectors, domains and slot keys', () => {
    assert(
      property(keyPathText, (text) => {
        expect(Selector.safeParse(text).success).toBe(true);
        expect(Domain.safeParse(text).success).toBe(true);
        expect(SlotKey.safeParse(text).success).toBe(true);
      }),
    );
  });

  test('generated roll options are valid, and dropping the namespace makes them invalid', () => {
    assert(
      property(rollOptionText, (text) => {
        expect(RollOption.safeParse(text).success).toBe(true);
        expect(RollOption.safeParse(text.replaceAll(':', '-')).success).toBe(false);
      }),
    );
  });

  test('a valid predicate reads to its tree and encodes back to its table', () => {
    assert(
      property(predicateTreeJson, (tree) => {
        const table = predicateTable(tree);
        const parsed: unknown = Predicate.parse(table);
        expect(parsed).toStrictEqual(tree);
        expect(z.encode(Predicate, Predicate.parse(table))).toStrictEqual(table);
      }),
    );
  });

  test('an extra key on any object statement is rejected', () => {
    assert(
      property(
        predicateStatementJson.filter((statement): statement is JsonObject => statement instanceof Object),
        string({ minLength: 1 }).filter((key) => !OPERATORS.has(key)),
        (statement, key) => {
          const { nodes, roots } = predicateTable([statement]);
          const root = nodes.at(-1);

          const keyed =
            root instanceof Object && !Array.isArray(root)
              ? [...nodes.slice(0, -1), Object.fromEntries([...Object.entries(root), [key, 'a:b']])]
              : nodes;

          expect(PredicateStatement.safeParse({ nodes: keyed, roots }).success).toBe(false);
        },
      ),
    );
  });

  test('arbitrary JSON never throws, whatever the schema', () => {
    assert(
      property(jsonValue(), constantFrom(...SCHEMAS), (json, schema) => {
        expect(() => schema.safeParse(json)).not.toThrow();
      }),
    );
  });

  test('any nesting depth is measured without throwing; past the limit it is rejected', () => {
    assert(
      property(integer({ min: 0, max: 5000 }), (depth) => {
        // The roots array is one level and each negation another.
        expect(Predicate.safeParse(negations(depth)).success).toBe(depth + 1 <= PREDICATE_DEPTH_MAX);
      }),
    );
  });
});
