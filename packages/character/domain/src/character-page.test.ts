import { describe, expect, test } from 'bun:test';

import { AncestryId, ContentId } from '@pioneer/rules/sdk';

import {
  CHARACTER_FILTER_PROPERTIES,
  CharacterFacetQuery,
  CharacterFilter,
  CharacterFilterProperty,
  CharacterFilters,
  filterConditionsOf,
} from './character-page';

const classId = ContentId.parse('00000000-0000-4000-8000-000000000001');
const ancestryId = AncestryId.parse('00000000-0000-4000-8000-000000000002');

describe('filterConditionsOf', () => {
  test('no filter makes no condition', () => {
    expect(filterConditionsOf(CharacterFilter.parse({}))).toStrictEqual([]);
  });

  test('a level range keeps the open end open', () => {
    expect(filterConditionsOf(CharacterFilter.parse({ minLevel: 3 }))).toStrictEqual([
      { property: 'level', operator: 'between', values: ['3', ''] },
    ]);

    expect(filterConditionsOf(CharacterFilter.parse({ maxLevel: 9 }))).toStrictEqual([
      { property: 'level', operator: 'between', values: ['', '9'] },
    ]);
  });

  test('class, ancestry and name each make one condition, after the level', () => {
    const filter = CharacterFilter.parse({ minLevel: 1, maxLevel: 2, classId, ancestry: ancestryId, name: 'kyr' });

    expect(filterConditionsOf(filter)).toStrictEqual([
      { property: 'level', operator: 'between', values: ['1', '2'] },
      { property: 'class', operator: 'is', values: [classId] },
      { property: 'ancestry', operator: 'is', values: [ancestryId] },
      { property: 'name', operator: 'contains', values: ['kyr'] },
    ]);
  });
});

describe('CharacterFilterProperty', () => {
  test('names exactly the properties the list can be filtered by', () => {
    expect(Object.keys(CHARACTER_FILTER_PROPERTIES)).toStrictEqual([...CharacterFilterProperty.options]);
  });

  test('rejects a property that is not one of them', () => {
    expect(CharacterFilterProperty.safeParse('level').success).toBe(true);
    expect(CharacterFilterProperty.safeParse('unlisted').success).toBe(false);
  });

  test('is what a filter and a facet query are checked against', () => {
    const typo = JSON.stringify([{ property: 'unlisted', operator: 'is', values: ['3'] }]);

    expect(CharacterFilters.safeParse(typo).success).toBe(false);
    expect(CharacterFacetQuery.safeParse({ property: 'unlisted' }).success).toBe(false);
  });

  test('is a type, so a typo fails to compile', () => {
    const known: CharacterFilterProperty = 'class';

    // @ts-expect-error -- "unlisted" is not a character filter property.
    const typo: CharacterFilterProperty = 'unlisted';

    const text: string = typo;

    expect([known, text]).toStrictEqual(['class', 'unlisted']);
  });
});
