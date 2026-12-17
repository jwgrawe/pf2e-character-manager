import { describe, expect, test } from 'bun:test';

import { CONTENT_FILTER_PROPERTIES, ContentFacetQuery, ContentListQuery } from './content-list';

const filters = (...conditions: ReadonlyArray<object>): string => JSON.stringify(conditions);

describe('CONTENT_FILTER_PROPERTIES', () => {
  test('has the common facets, and a range facet is a number', () => {
    expect(CONTENT_FILTER_PROPERTIES['traits']).toBe('set');
    expect(CONTENT_FILTER_PROPERTIES['level']).toBe('number');
  });
});

describe('ContentListQuery', () => {
  test('has defaults for everything but what it filters on', () => {
    const query = ContentListQuery.parse({});

    expect(query.kinds).toEqual([]);
    expect(query.filters).toEqual([]);
    expect(Number(query.limit)).toBe(50);
    expect(query.sort).toBeUndefined();
  });

  test('rejects a property no kind has', () => {
    const bad = filters({ property: 'nonsense', operator: 'is', values: ['x'] });

    expect(ContentListQuery.safeParse({ filters: bad }).success).toBe(false);
  });

  test('accepts a number past a smallint, as a price in copper pieces is', () => {
    const price = filters({ property: 'level', operator: 'gte', values: ['100000'] });

    expect(ContentListQuery.safeParse({ filters: price }).success).toBe(true);
  });

  test('rejects a sort the database does not serve', () => {
    expect(ContentListQuery.safeParse({ sort: 'price' }).success).toBe(false);
  });
});

describe('ContentFacetQuery', () => {
  test('counts a known property under the list scope', () => {
    const query = ContentFacetQuery.parse({ property: 'traits', kinds: 'spell,feat', query: 'fire' });

    expect(query.kinds).toEqual(['spell', 'feat']);
    expect(query.page).toBe(1);
  });

  test('rejects an unknown property', () => {
    expect(ContentFacetQuery.safeParse({ property: 'nonsense' }).success).toBe(false);
  });
});
