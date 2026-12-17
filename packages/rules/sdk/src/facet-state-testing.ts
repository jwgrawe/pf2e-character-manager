import * as z from 'zod';

import { FacetType, FacetValue, RangeBound } from './facet';
import type { FacetDefinition, FacetId } from './facet';
import { SelectionKind } from './facet-filter';
import type { FacetSelection, FilterState } from './facet-filter';
import type { QueryParams } from './query-params';

// oxlint-disable-next-line pioneer/no-primitive-domain-types -- a test helper reads the text a spec writes
function boundOf(side: string | undefined): RangeBound | undefined {
  const parsed = RangeBound.safeParse(side === undefined || side === '' ? undefined : Number(side));

  return parsed.success ? parsed.data : undefined;
}

// oxlint-disable-next-line pioneer/no-primitive-domain-types -- a test helper reads the text a spec writes
function selectionOf(facet: FacetDefinition, text: string): FacetSelection | undefined {
  if (facet.type === FacetType.Range) {
    const [low, high] = text.split('..');

    return { kind: SelectionKind.Range, min: boundOf(low), max: boundOf(high) };
  }

  const include = new Set<FacetValue>();
  const exclude = new Set<FacetValue>();

  for (const token of text.split(',')) {
    const excluded = token.startsWith('!');
    const parsed = FacetValue.safeParse(excluded ? token.slice(1) : token);

    if (parsed.success) {
      (excluded ? exclude : include).add(parsed.data);
    }
  }

  return {
    kind: SelectionKind.Values,
    include: [...include].filter((value) => !exclude.has(value)).toSorted(),
    exclude: [...exclude].toSorted(),
  };
}

/** The filter state `params` write, for specs that need a state without building its selections by hand. */
export function filterStateOf(params: QueryParams, facets: ReadonlyArray<FacetDefinition>): FilterState {
  const state = new Map<FacetId, FacetSelection>();

  for (const facet of facets) {
    const text = params[`f.${facet.id}`];
    // oxlint-disable-next-line pioneer/no-primitive-domain-types -- a test helper reads the text a spec writes
    const given = z.string().safeParse(text);
    const selection = given.success ? selectionOf(facet, given.data) : undefined;

    if (selection !== undefined) {
      state.set(facet.id, selection);
    }
  }

  return state;
}
