import { ContentKindSchema, ContentPackId } from '@pioneer/rules/core';
import {
  facetsFor,
  FacetType,
  REGISTERED_KINDS,
  SearchLimit,
  SearchOffset,
  SearchText,
  SearchTotal,
} from '@pioneer/rules/sdk';
import {
  commaList,
  ContentLocale,
  Endpoint,
  FacetPage,
  facetQuery,
  FilterKind,
  filtersParam,
  HttpMethod,
  INTEGER_BOUNDS,
  NoBody,
  NoParams,
  SortDirection,
  SOURCE_CONTENT_LOCALE,
} from '@pioneer/shared/kernel';
import type { FilterProperties, ValueOf } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { ContentEntry } from './typed-content-entry';

/** Most kinds or packs one list may name, as for a search. */
const LIST_NAMES_MAX = 64;
const LIST_LIMIT_DEFAULT = 50;

/**
 * What a facet's filter reads as on the wire: a range facet is a number, every other facet (a flag's `yes` and `no`
 * included) is a set of values.
 */
function filterKindOf(type: FacetType): FilterKind {
  return type === FacetType.Range ? FilterKind.Number : FilterKind.Set;
}

/**
 * The filterable properties of the content list: every facet of every kind, by id. A facet id means the same in each
 * kind that has it, so one map serves a list of any kinds; a condition on a facet that a listed kind lacks keeps
 * no entry of that kind, as it does in the browser.
 */
export const CONTENT_FILTER_PROPERTIES: FilterProperties = Object.fromEntries(
  facetsFor(REGISTERED_KINDS).map((facet) => [facet.id, filterKindOf(facet.type)]),
);

/** The ways a list can be ordered; the others a table shows are derived, so the database does not sort on them. */
export const ContentSort = { Name: 'name', Level: 'level', Rarity: 'rarity', Kind: 'kind' } as const;

export type ContentSort = ValueOf<typeof ContentSort>;

/**
 * The scope both list endpoints share: what to list, in which locale, and the words that narrow it. `kinds` narrows to
 * those kinds (none means every kind); `packs` names homebrew packs to list besides the official ones, and those the
 * caller may not read are ignored. Legacy content is left out unless `legacy` asks for it, as for a search. `query`
 * keeps the entries whose name or description match its words.
 */
const ContentScope = {
  kinds: commaList(ContentKindSchema, LIST_NAMES_MAX),
  packs: commaList(ContentPackId, LIST_NAMES_MAX),
  legacy: z.stringbool().default(false),
  locale: ContentLocale.default(SOURCE_CONTENT_LOCALE),
  query: SearchText.optional(),
};

/**
 * A page of the content list: the entries of `kinds` that `filters` keep, in `sort` order (best match first when
 * `query` is given and `sort` is not), `limit` of them from `offset`. Numbers on a filter are 32-bit, which a price in
 * copper pieces needs.
 */
export const ContentListQuery = z.strictObject({
  ...ContentScope,
  filters: filtersParam(CONTENT_FILTER_PROPERTIES, INTEGER_BOUNDS),
  sort: z.enum(Object.values(ContentSort)).optional(),
  direction: z.enum(SortDirection).default(SortDirection.Asc),
  limit: SearchLimit.default(SearchLimit.parse(LIST_LIMIT_DEFAULT)),
  offset: SearchOffset.default(SearchOffset.parse(0)),
});

export type ContentListQuery = z.output<typeof ContentListQuery>;

/** One page of the list: the entries, without their descriptions and named in the locale, and how many matched in all. */
export const ContentListPage = z.strictObject({
  entries: z.array(ContentEntry).readonly(),
  total: SearchTotal,
});

export type ContentListPage = z.infer<typeof ContentListPage>;

/**
 * The values of one property among the entries the filters keep, as a facet count. The property's own picks are left
 * out of what is counted, so choosing a value does not hide the others.
 */
export const ContentFacetQuery = facetQuery(CONTENT_FILTER_PROPERTIES, INTEGER_BOUNDS).extend(ContentScope);

export type ContentFacetQuery = z.output<typeof ContentFacetQuery>;

/**
 * The content list and its facet counts, filtered and counted by the database over each entry's stored facets
 * (ADR-0090). Public (ADR-0007) for official content; a request that names homebrew packs is answered `private`.
 */
export const ContentListContract = {
  list: new Endpoint({
    method: HttpMethod.Get,
    path: '/content/entries',
    params: NoParams,
    query: ContentListQuery,
    body: NoBody,
    response: ContentListPage,
  }),
  facets: new Endpoint({
    method: HttpMethod.Get,
    path: '/content/facets',
    params: NoParams,
    query: ContentFacetQuery,
    body: NoBody,
    response: FacetPage,
  }),
} as const;
