import { kindOption } from '@pioneer/rules/grants';
import { CHOICES_MAX } from '@pioneer/rules/rule-elements';
import { EntrySlug, Slug, slugName } from '@pioneer/rules/sdk';
import type { ContentKind } from '@pioneer/rules/sdk';
import * as z from 'zod';

import { documentKind, entrySlugOf } from './entry-slugs';
import type { SelectedEntry } from './select-entries';
import { isFields } from './translate-choice-reads';
import type { Fields } from './translate-choice-reads';
import { namespacedStatement } from './translate-modifiers';

/**
 * A `ChoiceSet` that reads its choices from an actor flag (`"choices": "flags.system.kineticist.elements"`), which
 * other items fill with `ActiveEffectLike` elements in `add` mode: each adds one option to the flag, so the options on
 * offer are those of the items the character has. Pioneer keeps no actor flags, so the pool is worked out at import
 * time: the `ChoiceSet` lists every option any item of the import adds, each offered while the item that adds it is on
 * the character (its own roll option, `feature:air-gate`) and while its own predicate holds. The `ActiveEffectLike`
 * elements that fill the flag are then dropped, as the list says what they said.
 *
 * Foundry names a pick by any text, `blasting-beams:agile`; Pioneer's is a slug, so a colon in a pick becomes a hyphen
 * (`blasting-beams-agile`), and so does the one in every roll option of the `ChoiceSet`'s namespace that reads it
 * (`awakening:blasting-beams:agile` is `awakening:blasting-beams-agile`).
 */

/** The flag paths Foundry keeps a pool under. */
const POOL_PATH = /^flags\.system\.[A-Za-z][\w.]*$/u;

/** One option a document adds to a pool: its label and pick, and when it is on offer. */
const PoolOption = z.strictObject({
  label: z.string(),
  value: z.union([z.string(), z.number()]),
  predicate: z.array(z.unknown()).optional(),
});

/** An `ActiveEffectLike` that adds one option to a pool. */
const Contribution = z.strictObject({
  key: z.literal('ActiveEffectLike'),
  mode: z.literal('add'),
  path: z.string().regex(POOL_PATH),
  priority: z.number().optional(),
  predicate: z.array(z.unknown()).optional(),
  value: PoolOption,
});

/** An `ActiveEffectLike` that empties a pool before the items that add to it do. */
const Reset = z.strictObject({
  key: z.literal('ActiveEffectLike'),
  mode: z.literal('override'),
  path: z.string().regex(POOL_PATH),
  priority: z.number().optional(),
  value: z.tuple([]),
});

/** A document of the import, as far as pools are concerned. */
export interface PoolSource {
  readonly kind: ContentKind;
  readonly slug: string;
  readonly rules: ReadonlyArray<unknown>;
}

/** What the import knows of each pool: its options, and the roll option namespaces whose picks lost their colons. */
export interface ChoicePools {
  /** Each option of a pool as a `ChoiceSet` lists it, by the flag path. */
  readonly choices: ReadonlyMap<string, ReadonlyArray<Fields>>;
  /** For each namespace (`awakening`) of the `ChoiceSet`s that read a pool, the picks of that pool that had a colon. */
  readonly flattened: ReadonlyMap<string, ReadonlySet<string>>;
}

export const NO_POOLS: ChoicePools = { choices: new Map(), flattened: new Map() };

/** One option a document adds to a pool, before the pool is made. */
interface Added {
  readonly path: string;
  readonly option: string;
  readonly value: string;
  readonly label: string;
  readonly predicate: ReadonlyArray<unknown>;
  /** Foundry's pick, which may have a colon where Pioneer's does not. */
  readonly original: string;
}

/** `value` as JSON with each object's keys in order, so two spellings of one structure compare equal. */
function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, each: unknown) =>
    isFields(each)
      ? Object.fromEntries(Object.entries(each).toSorted(([left], [right]) => left.localeCompare(right)))
      : each,
  );
}

/** The text that names a pick in a roll option. */
function slugOfPick(value: string | number): string {
  return String(value).replaceAll(':', '-');
}

/** What `raw` adds to a pool, for the document whose own roll option is `option`. */
function addedBy(raw: unknown, option: string): Added | undefined {
  const parsed = Contribution.safeParse(raw);

  if (!parsed.success || !Slug.safeParse(slugOfPick(parsed.data.value.value)).success) {
    return undefined;
  }

  const { path, predicate = [], value } = parsed.data;

  return {
    path,
    option,
    value: slugOfPick(value.value),
    original: String(value.value),
    label: value.label,
    predicate: [...predicate, ...(value.predicate ?? [])].map((statement) => namespacedStatement(statement)),
  };
}

/** The flag paths the `ChoiceSet`s among `sources` read, and the roll option namespaces of the ones that set one. */
function readPaths(sources: ReadonlyArray<PoolSource>): ReadonlyMap<string, ReadonlySet<string>> {
  const paths = new Map<string, Set<string>>();

  for (const { rules } of sources) {
    for (const raw of rules) {
      if (
        isFields(raw) &&
        raw['key'] === 'ChoiceSet' &&
        typeof raw['choices'] === 'string' &&
        POOL_PATH.test(raw['choices'])
      ) {
        const namespaces = paths.get(raw['choices']) ?? new Set<string>();

        if (typeof raw['rollOption'] === 'string') {
          namespaces.add(raw['rollOption']);
        }

        paths.set(raw['choices'], namespaces);
      }
    }
  }

  return paths;
}

/** The option a document sets for itself, `feature:air-gate`; none for a kind that sets none. */
function optionOf({ kind, slug }: PoolSource): string | undefined {
  const entry = EntrySlug.safeParse(slug);

  return entry.success ? kindOption(kind, slugName(entry.data)) : undefined;
}

/** `added` by the pick each adds. */
function groupByValue(added: ReadonlyArray<Added>): ReadonlyMap<string, ReadonlyArray<Added>> {
  const groups = new Map<string, Array<Added>>();

  for (const each of added) {
    groups.set(each.value, [...(groups.get(each.value) ?? []), each]);
  }

  return groups;
}

/**
 * The options of one pool as a `ChoiceSet` lists them: one for each pick, offered while any item that adds it is
 * on the character. Items that add the same pick must agree on its label and predicate; if they do not, or one sets no
 * roll option, there is no pool, and the `ChoiceSet` stays in the backlog.
 */
function poolOf(added: ReadonlyArray<Added>): ReadonlyArray<Fields> | undefined {
  const byValue = groupByValue(added);
  const pool: Array<Fields> = [];

  for (const [value, group] of byValue) {
    const [first] = group;

    const sameAsFirst = ({ label, predicate }: Added): boolean =>
      label === first?.label && stableJson(predicate) === stableJson(first.predicate);

    if (first === undefined || !group.every((each) => sameAsFirst(each))) {
      return undefined;
    }

    const holders = new Set(group.map(({ option }) => option));
    const options = [...holders].toSorted();
    const holder = options.length === 1 ? options : [{ or: options }];

    pool.push({ value, label: first.label, predicate: [...holder, ...first.predicate] });
  }

  return pool;
}

/** The flag path an `ActiveEffectLike` sets, if `raw` is one. */
function pathOf(raw: unknown): string | undefined {
  return isFields(raw) && raw['key'] === 'ActiveEffectLike' && typeof raw['path'] === 'string'
    ? raw['path']
    : undefined;
}

/** What the items add to one flag path, if every element that sets it is one that adds an option or empties the pool. */
function contributionsTo(path: string, sources: ReadonlyArray<PoolSource>): ReadonlyArray<Added> | undefined {
  const setters = sources.flatMap((source) =>
    source.rules.filter((raw) => pathOf(raw) === path).map((raw) => ({ raw, option: optionOf(source) })),
  );

  const adders = setters.filter(({ raw }) => !Reset.safeParse(raw).success);
  const added = adders.map(({ raw, option }) => (option === undefined ? undefined : addedBy(raw, option)));

  return adders.length === 0 || added.some((each) => each === undefined)
    ? undefined
    : added.filter((each) => each !== undefined);
}

/** What a selected document adds to the pools its pack's `ChoiceSet`s read. */
export function poolSourceOf(source: SelectedEntry): PoolSource {
  return { kind: documentKind(source), slug: entrySlugOf(source), rules: source.document.system.rules };
}

/** The pools `sources` make, for every flag path one of their `ChoiceSet`s reads and some item adds to. */
export function choicePoolsOf(sources: ReadonlyArray<PoolSource>): ChoicePools {
  const choices = new Map<string, ReadonlyArray<Fields>>();
  const flattened = new Map<string, Set<string>>();

  for (const [path, namespaces] of readPaths(sources)) {
    const added = contributionsTo(path, sources);
    const pool = added === undefined ? undefined : poolOf(added);

    if (added !== undefined && pool !== undefined && pool.length <= CHOICES_MAX) {
      choices.set(path, pool);

      const picks = added.map(({ original }) => original).filter((pick) => pick.includes(':'));

      for (const namespace of picks.length === 0 ? [] : namespaces) {
        flattened.set(namespace, new Set([...(flattened.get(namespace) ?? []), ...picks]));
      }
    }
  }

  return { choices, flattened };
}

/** Whether `raw` is an element that fills a pool the import made, whose options the `ChoiceSet` that reads the flag lists. */
export function fillsPool(raw: unknown, pools: ChoicePools): boolean {
  const filling = Contribution.safeParse(raw).success || Reset.safeParse(raw).success;

  return filling && isFields(raw) && typeof raw['path'] === 'string' && pools.choices.has(raw['path']);
}

/** `raw`, a `ChoiceSet` over a pool, with the pool's options as its choices; any other element as it is. */
export function withPooledChoices<Raw>(raw: Raw, pools: ChoicePools): Raw | Fields {
  if (!isFields(raw) || raw['key'] !== 'ChoiceSet' || typeof raw['choices'] !== 'string') {
    return raw;
  }

  const choices = pools.choices.get(raw['choices']);

  return choices === undefined ? raw : { ...raw, choices };
}

/** `raw`, a `ChoiceSet` whose choices `withPooledChoices` listed, as the one among `original` it came from; any other as it is. */
export function withPoolPath(raw: unknown, original: ReadonlyArray<unknown>, pools: ChoicePools): unknown {
  if (!isFields(raw) || raw['key'] !== 'ChoiceSet' || !Array.isArray(raw['choices'])) {
    return raw;
  }

  const source = original.find(
    (each) =>
      isFields(each) &&
      each['key'] === 'ChoiceSet' &&
      typeof each['choices'] === 'string' &&
      pools.choices.has(each['choices']) &&
      Object.entries(each).every(
        ([field, value]) => field === 'choices' || stableJson(withFlatPicks(value, pools)) === stableJson(raw[field]),
      ),
  );

  return source ?? raw;
}

/** A roll option of a namespace whose picks are flattened: `awakening:blasting-beams:agile`. */
function flatOption(text: string, namespaces: ReadonlyMap<string, ReadonlySet<string>>): string {
  const [namespace, ...rest] = text.split(':');
  const pick = rest.join(':');

  return namespace !== undefined && namespaces.get(namespace)?.has(pick) === true
    ? `${namespace}:${slugOfPick(pick)}`
    : text;
}

/** `node` with each roll option of a flattened namespace spelled with the hyphenated pick. */
export function withFlatPicks(node: unknown, pools: ChoicePools): unknown {
  if (pools.flattened.size === 0) {
    return node;
  }

  if (typeof node === 'string') {
    return flatOption(node, pools.flattened);
  }

  if (Array.isArray(node)) {
    const items = node.map((each: unknown) => withFlatPicks(each, pools));

    return items.every((item, index) => item === node[index]) ? node : items;
  }

  if (!isFields(node)) {
    return node;
  }

  const fields = Object.entries(node).map(([field, each]) => [field, withFlatPicks(each, pools)] as const);

  return fields.every(([field, each]) => each === node[field]) ? node : Object.fromEntries(fields);
}
