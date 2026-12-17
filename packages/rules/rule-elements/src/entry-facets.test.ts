import { describe, expect, test } from 'bun:test';

import { contentId, ContentKind, entrySlug, PackId, Slug } from '@pioneer/rules/core';
import { CommonFacet, entryFacets } from '@pioneer/rules/sdk';

import { ContentEntry } from './typed-content-entry';

const description = [{ type: 'paragraph', content: [{ type: 'text', text: 'A trait.' }] }];

/** A trait entry: the smallest kind, so the common facets are all it has. */
function trait(fields: { readonly level?: number; readonly traits?: ReadonlyArray<string> }): ContentEntry {
  const slug = entrySlug(ContentKind.Trait, Slug.parse('shadowy'));

  const base = {
    id: contentId(PackId.parse('player-core'), slug),
    pack: 'player-core',
    kind: ContentKind.Trait,
    slug,
    name: 'Shadowy',
    rarity: 'common',
    traits: fields.traits ?? [],
    sources: [{ kind: 'book', book: 'player-core', page: 1 }],
    description,
    rules: [],
    data: { appliesTo: [] },
  };

  return ContentEntry.parse(fields.level === undefined ? base : { ...base, level: fields.level });
}

describe('entryFacets', () => {
  test('lists the values of a set facet', () => {
    const facets = entryFacets(trait({ traits: ['fire', 'evil'] }));

    expect(
      [...(facets[CommonFacet.Traits] ?? [])].map(String).toSorted((left, right) => left.localeCompare(right)),
    ).toStrictEqual(['evil', 'fire']);
    expect(JSON.stringify(facets[CommonFacet.Rarity])).toBe('["common"]');
  });

  test('gives a range facet numbers, and the unknown value as text', () => {
    const levelled = entryFacets(trait({ level: 3 }));
    const unlevelled = entryFacets(trait({}));

    expect(JSON.stringify(levelled[CommonFacet.Level])).toBe('[3]');
    expect(JSON.stringify(unlevelled[CommonFacet.Level])).toBe('["_unknown"]');
  });

  test('has no key for a facet with no values, such as no traits', () => {
    expect(entryFacets(trait({}))).not.toHaveProperty(CommonFacet.Traits);
  });
});
