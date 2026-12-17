import * as z from 'zod';

import type { ContentEntryModel } from './content-entry';
import { COMMON_FACETS, FacetId, FacetType, FacetValue, facetValues, UNKNOWN } from './facet';
import type { FacetDefinition } from './facet';
import { REGISTERED_KINDS } from './kind-data';
import { facetsFor } from './kind-facets';

/** A range facet's value as a number, so a database compares and sorts it as one. */
export const FacetNumber = z.int().brand<'FacetNumber'>();

export type FacetNumber = z.infer<typeof FacetNumber>;

/**
 * What an entry gives each facet of its kind, as `content_entries.facets` stores it: a facet's values in a list, a
 * range facet's as numbers (`level: [3]`) and its unknown value as `_unknown`. A facet the entry has no values for has
 * no key.
 */
export const EntryFacets = z.record(FacetId, z.array(z.union([FacetValue, FacetNumber])).readonly());

export type EntryFacets = z.infer<typeof EntryFacets>;

/**
 * The facets of the kind an entry is of: the common ones and the kind's own. A kind without a `data` schema has
 * only the common ones.
 */
function facetsOfEntry(entry: ContentEntryModel): ReadonlyArray<FacetDefinition> {
  const registered = REGISTERED_KINDS.find((kind) => kind === entry.kind);

  return registered === undefined ? COMMON_FACETS : facetsFor([registered]);
}

/**
 * The facet values of `entry`, to store beside it. They are what the content browser filters and counts on the
 * server, so they come from the same `facetValues` the engine filters with: a filter in SQL keeps what
 * `filterEntries` keeps.
 */
export function entryFacets(entry: ContentEntryModel): EntryFacets {
  const found = facetsOfEntry(entry).map((facet) => {
    const numbers = facet.type === FacetType.Range;

    return [
      facet.id,
      // A range value that is no whole number cannot be stored as one: it is left out, not a failed seed.
      facetValues(entry, facet).flatMap((value): Array<FacetValue | FacetNumber> => {
        if (!numbers || value === UNKNOWN) {
          return [value];
        }

        const number = FacetNumber.safeParse(Number(value));

        return number.success ? [number.data] : [];
      }),
    ] as const;
  });

  return Object.fromEntries(found.filter(([, values]) => values.length > 0));
}
