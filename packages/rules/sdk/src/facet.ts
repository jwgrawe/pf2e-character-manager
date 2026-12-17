import { jsonEntries, Rarity, Slug } from '@pioneer/rules/core';
import type { ContentKind, JsonValue } from '@pioneer/rules/core';
import type { ValueOf } from '@pioneer/shared/kernel';
import * as z from 'zod';

import type { ContentEntryModel } from './content-entry';

/**
 * How a facet narrows a list (content-model.md, "Filters"): `set` picks values (OR within, exclusions allowed),
 * `range` bounds a number from below and above, and `flag` is a yes or no.
 */
export const FacetType = { Set: 'set', Range: 'range', Flag: 'flag' } as const;

export type FacetType = ValueOf<typeof FacetType>;

/** A facet's id, which is also its name in the URL: `level`, `traits`. */
export const FacetId = Slug.brand<'FacetId'>();

export type FacetId = z.infer<typeof FacetId>;

/** The value an entry gives a facet when the field the facet reads is missing. Not a slug, so it can't clash. */
const UNKNOWN_VALUE = '_unknown';

/** A whole number, possibly negative: a creature's level is -1. */
const INTEGER = /^-?\d+$/u;

/** A slug (content-id.ts), an integer, or the unknown value. */
const FACET_VALUE = /^(?:_unknown|-?\d+|[a-z\d](?:[a-z\d]|-(?=[a-z\d]))*)$/u;

/**
 * One value of a facet as it appears in counts and the URL: a slug (`fire`, `uncommon`), a whole number for a
 * range facet, `yes` or `no` for a flag, or `_unknown`.
 */
export const FacetValue = z.string().regex(FACET_VALUE).brand<'FacetValue'>();

export type FacetValue = z.infer<typeof FacetValue>;

/** A bound of a range facet's selection, inclusive. */
export const RangeBound = z.int().brand<'RangeBound'>();

export type RangeBound = z.infer<typeof RangeBound>;

/**
 * A range facet's values per unit shown: bulk counts tenths, so its scale is 10 and a value of 10 is 1 Bulk. Display
 * only: URL bounds stay in the stored unit (`f.bulk=..10` is up to 1 Bulk).
 */
export const RangeScale = z.int().positive().brand<'RangeScale'>();

export type RangeScale = z.infer<typeof RangeScale>;

export const FlagValue = { Yes: 'yes', No: 'no' } as const;

export type FlagValue = ValueOf<typeof FlagValue>;

/** A message key for a facet or one of its values, in the `en` bundle of `rules/messages`, under `rules.facet.*`. */
export const FacetLabel = z.string().brand<'FacetLabel'>();

export type FacetLabel = z.infer<typeof FacetLabel>;

/** Where a facet reads its values: property names from the entry down. An array on the way is read element-wise. */
export type FacetPath = ReadonlyArray<PropertyKey>;

/**
 * Reads what a field path can't: the leaves an entry gives a facet, computed (a range band from a range in feet).
 * `undefined` among them marks a missing field, as a path would; an entry of a kind the facet isn't about gives none.
 */
/** A scalar a facet reads from an entry: `undefined` marks a missing field. */
export type FacetLeaf = string | number | boolean | null | undefined;

export type FacetDerive = (entry: ContentEntryModel) => ReadonlyArray<FacetLeaf>;

interface FacetBase {
  readonly id: FacetId;
  readonly type: FacetType;
  readonly label: FacetLabel;
  readonly values?: ReadonlyMap<FacetValue, FacetLabel>;
  /**
   * The kinds a facet reads when it reads only some of the kinds it is listed for (weapon group among the
   * equipment kinds), so a UI can hide it unless the list holds one of them. Absent, it reads them all.
   */
  readonly appliesTo?: ReadonlyArray<ContentKind>;
  /** How many of a range facet's values make one of the unit it is shown in; absent is 1. */
  readonly scale?: RangeScale;
}

/**
 * A facet as data: adding one is a definition, not a UI change. It reads a field `path`, or `derive`s its values. A
 * `set` facet whose values are a closed list names them with their labels; one whose values come from content
 * (traits, books) leaves `values` out.
 */
export type FacetDefinition =
  | (FacetBase & { readonly path: FacetPath; readonly derive?: undefined })
  | (FacetBase & { readonly derive: FacetDerive; readonly path?: undefined });

export const FacetMessage = {
  Level: FacetLabel.parse('rules.facet.label.level'),
  Rarity: FacetLabel.parse('rules.facet.label.rarity'),
  Traits: FacetLabel.parse('rules.facet.label.traits'),
  Book: FacetLabel.parse('rules.facet.label.book'),
  Pack: FacetLabel.parse('rules.facet.label.pack'),
  Unknown: FacetLabel.parse('rules.facet.unknown'),
  Yes: FacetLabel.parse('rules.facet.yes'),
  No: FacetLabel.parse('rules.facet.no'),
} as const;

/** Labels for a closed set, from its values and the message key of each. */
export function facetLabels(keys: Readonly<Record<string, string>>): ReadonlyMap<FacetValue, FacetLabel> {
  return new Map(Object.entries(keys).map(([value, key]) => [FacetValue.parse(value), FacetLabel.parse(key)]));
}

const RARITY_LABELS: ReadonlyMap<FacetValue, FacetLabel> = new Map([
  [FacetValue.parse(Rarity.Common), FacetLabel.parse('rules.facet.rarity.common')],
  [FacetValue.parse(Rarity.Uncommon), FacetLabel.parse('rules.facet.rarity.uncommon')],
  [FacetValue.parse(Rarity.Rare), FacetLabel.parse('rules.facet.rarity.rare')],
  [FacetValue.parse(Rarity.Unique), FacetLabel.parse('rules.facet.rarity.unique')],
]);

export const UNKNOWN = FacetValue.parse(UNKNOWN_VALUE);
const YES = FacetValue.parse(FlagValue.Yes);
const NO = FacetValue.parse(FlagValue.No);

/** Labels of the values every flag facet has. */
export const FLAG_LABELS: ReadonlyMap<FacetValue, FacetLabel> = new Map([
  [YES, FacetMessage.Yes],
  [NO, FacetMessage.No],
]);

/** The ids of the facets every kind has, for presets that pick them. */
export const CommonFacet = {
  Level: FacetId.parse('level'),
  Rarity: FacetId.parse('rarity'),
  Traits: FacetId.parse('traits'),
  Book: FacetId.parse('book'),
  Pack: FacetId.parse('pack'),
} as const;

/** Facets every kind has, from the envelope. */
export const COMMON_FACETS: ReadonlyArray<FacetDefinition> = [
  { id: CommonFacet.Level, type: FacetType.Range, path: ['level'], label: FacetMessage.Level },
  {
    id: CommonFacet.Rarity,
    type: FacetType.Set,
    path: ['rarity'],
    label: FacetMessage.Rarity,
    values: RARITY_LABELS,
  },
  { id: CommonFacet.Traits, type: FacetType.Set, path: ['traits'], label: FacetMessage.Traits },
  { id: CommonFacet.Book, type: FacetType.Set, path: ['sources', 'book'], label: FacetMessage.Book },
  { id: CommonFacet.Pack, type: FacetType.Set, path: ['pack'], label: FacetMessage.Pack },
];

const FLAG = z.boolean();

/** What a field path finds: the leaves it reaches, `undefined` where a step was missing. */
function leaves(value: JsonValue, path: FacetPath): ReadonlyArray<JsonValue> {
  if (Array.isArray(value)) {
    return value.flatMap((item: JsonValue) => leaves(item, path));
  }

  const [head, ...rest] = path;

  if (head === undefined) {
    return [value];
  }

  const child = jsonEntries(value)?.find(([name]) => name === String(head))?.[1];

  return child === undefined ? [undefined] : leaves(child, rest);
}

/** A leaf as a value of a facet of `type`, or `undefined` if it isn't one. */
function leafValue(leaf: JsonValue, type: FacetType): FacetValue | undefined {
  if (type === FacetType.Flag) {
    const flag = FLAG.safeParse(leaf);

    if (!flag.success) {
      return undefined;
    }

    return flag.data ? YES : NO;
  }

  const text = Number.isInteger(leaf) ? Number(leaf).toString() : leaf;
  const parsed = FacetValue.safeParse(text);

  if (!parsed.success || (type === FacetType.Range && !INTEGER.test(parsed.data))) {
    return undefined;
  }

  return parsed.data;
}

/** The values `found` leaves give a facet of `type`, each once; a missing field gives the unknown value. */
export function leafFacetValues(found: ReadonlyArray<JsonValue>, type: FacetType): ReadonlyArray<FacetValue> {
  const values = new Set(found.flatMap((leaf) => leafValue(leaf, type) ?? []));

  if (values.size === 0 && found.includes(undefined)) {
    return [UNKNOWN];
  }

  return [...values];
}

/**
 * The values `entry` gives `facet`, each once. An entry with none where the field is missing gives the unknown
 * value, so it stays findable; an empty list (no traits) gives none.
 */
export function facetValues(entry: ContentEntryModel, facet: FacetDefinition): ReadonlyArray<FacetValue> {
  const found = facet.derive === undefined ? leaves(entry, facet.path) : facet.derive(entry);

  return leafFacetValues(found, facet.type);
}
