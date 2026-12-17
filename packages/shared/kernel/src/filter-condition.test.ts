import { describe, expect, test } from 'bun:test';

import { conditionHolds, FilterKind, filterSchema, filtersParam } from './filter-condition';
import type { FilterCondition } from './filter-condition';

const PROPERTIES = {
  name: FilterKind.Text,
  level: FilterKind.Number,
  trait: FilterKind.Set,
  holder: FilterKind.EntityRef,
} as const;

const schema = filterSchema(PROPERTIES);

const ID = '0e7d5c1e-3f0b-4b5e-9a6d-6a1f2b3c4d5e';

describe('filterSchema', () => {
  test('accepts an operator the property’s kind allows', () => {
    const parsed = schema.safeParse([
      { property: 'level', operator: 'between', values: ['2', ''] },
      { property: 'trait', operator: 'isAnyOf', values: ['fire', 'cold'] },
      { property: 'name', operator: 'contains', values: ['kyr'] },
    ]);

    expect(parsed.success).toBe(true);
  });

  test.each([
    ['gt on a text property', { property: 'name', operator: 'gt', values: ['a'] }],
    ['contains on a number', { property: 'level', operator: 'contains', values: ['1'] }],
    ['isAnyOf on a number', { property: 'level', operator: 'isAnyOf', values: ['1'] }],
    ['an unknown property', { property: 'owner', operator: 'is', values: ['x'] }],
    ['an unknown operator', { property: 'name', operator: 'like', values: ['x'] }],
    ['no value', { property: 'name', operator: 'is', values: [] }],
    ['two values for is', { property: 'name', operator: 'is', values: ['a', 'b'] }],
    ['a text value on a number', { property: 'level', operator: 'gt', values: ['high'] }],
    ['between with one bound', { property: 'level', operator: 'between', values: ['1'] }],
    ['an extra key', { property: 'name', operator: 'is', values: ['a'], extra: true }],
    ['a holder that is not an id', { property: 'holder', operator: 'is', values: ['kyra'] }],
    ['isEmpty with a value', { property: 'holder', operator: 'isEmpty', values: ['x'] }],
    ['isEmpty on a text property', { property: 'name', operator: 'isEmpty', values: [] }],
    ['contains on an entity reference', { property: 'holder', operator: 'contains', values: ['x'] }],
  ])('rejects %s', (_name, condition) => {
    expect(schema.safeParse([condition]).success).toBe(false);
  });
});

const condition = (values: ReadonlyArray<string>): FilterCondition => ({
  property: 'trait',
  operator: 'isAnyOf',
  values: [...values],
});

describe('entity references', () => {
  test.each([
    { property: 'holder', operator: 'is', values: [ID] },
    { property: 'holder', operator: 'isNot', values: [ID] },
    { property: 'holder', operator: 'isAnyOf', values: [ID, ID] },
    { property: 'holder', operator: 'isEmpty', values: [] },
  ])('accepts %j', (entry) => {
    expect(schema.safeParse([entry]).success).toBe(true);
  });
});

describe('request limits', () => {
  test('20 conditions pass and 21 fail', () => {
    const one = condition(['fire']);
    const twenty = Array.from({ length: 20 }, () => one);
    const twentyOne = Array.from({ length: 21 }, () => one);
    expect(schema.safeParse(twenty).success).toBe(true);
    expect(schema.safeParse(twentyOne).success).toBe(false);
  });

  test('100 values pass and 101 fail', () => {
    const hundred = [condition(Array.from({ length: 100 }, () => 'a'))];
    const hundredOne = [condition(Array.from({ length: 101 }, () => 'a'))];
    expect(schema.safeParse(hundred).success).toBe(true);
    expect(schema.safeParse(hundredOne).success).toBe(false);
  });

  test('a value of 200 characters passes and 201 fails', () => {
    expect(schema.safeParse([{ property: 'name', operator: 'contains', values: ['a'.repeat(200)] }]).success).toBe(
      true,
    );
    expect(schema.safeParse([{ property: 'name', operator: 'contains', values: ['a'.repeat(201)] }]).success).toBe(
      false,
    );
  });

  test.each(['2.5', '32768', '-32769', '1e300', '99999999999'])('a level of %s does not fit a smallint', (value) => {
    expect(schema.safeParse([{ property: 'level', operator: 'gte', values: [value] }]).success).toBe(false);
  });

  test.each(['-32768', '32767', '0'])('a level of %s fits', (value) => {
    expect(schema.safeParse([{ property: 'level', operator: 'gte', values: [value] }]).success).toBe(true);
  });
});

describe('filtersParam', () => {
  const param = filtersParam(PROPERTIES);

  test('reads JSON text, and absent means none', () => {
    expect(param.parse(undefined)).toStrictEqual([]);
    expect(param.parse('[{"property":"level","operator":"gt","values":["3"]}]')).toHaveLength(1);
  });

  test('rejects text that is not JSON', () => {
    expect(param.safeParse('level').success).toBe(false);
  });
});

describe('conditionHolds', () => {
  test('numbers compare as numbers and an open bound is open', () => {
    const between: FilterCondition = { property: 'level', operator: 'between', values: ['', '9'] };
    expect(conditionHolds(FilterKind.Number, between, 10)).toBe(false);
    expect(conditionHolds(FilterKind.Number, between, 2)).toBe(true);
  });

  test('contains ignores case and is not keeps a missing value', () => {
    expect(conditionHolds(FilterKind.Text, { property: 'name', operator: 'contains', values: ['KYR'] }, 'Kyra')).toBe(
      true,
    );

    expect(conditionHolds(FilterKind.Set, { property: 'trait', operator: 'isNot', values: ['fire'] }, undefined)).toBe(
      true,
    );
  });

  test('isEmpty holds only for a missing value', () => {
    const isEmpty: FilterCondition = { property: 'holder', operator: 'isEmpty', values: [] };
    expect(conditionHolds(FilterKind.EntityRef, isEmpty, undefined)).toBe(true);
    expect(conditionHolds(FilterKind.EntityRef, isEmpty, 'kyra')).toBe(false);
    expect(conditionHolds(FilterKind.Number, isEmpty, 3)).toBe(false);
  });
});
