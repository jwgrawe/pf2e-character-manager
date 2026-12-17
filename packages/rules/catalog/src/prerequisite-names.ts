import { kindOption } from '@pioneer/rules/grants';
import type { ContentEntry } from '@pioneer/rules/rule-elements';
import { RuleElementKey } from '@pioneer/rules/rule-elements';
import { ContentKind, slugName } from '@pioneer/rules/sdk';
import type { ContentId, RollOption } from '@pioneer/rules/sdk';

/**
 * The kinds a prerequisite names by their name: other feats, ancestry features, ancestries, heritages, classes and
 * deities. Backgrounds, spells and the rest share names with these (Warrior, Untamed Form) but no prerequisite means
 * them. Class features are left out, bar the options a class dedication offers (a muse, a druidic order): Bard and
 * Druid Dedication pick one and set `feature:<slug>` for it (#618), so `feature:warrior` reads true for a character
 * who has it either way. The rest an archetype gives without the class feature, so a name would read false for a
 * character who meets it. A class feature that is also a feat (Shield Block) grants the feat, which names it.
 */
export const NAMED_KINDS: ReadonlyArray<ContentKind> = [
  ContentKind.Feat,
  ContentKind.ClassFeature,
  ContentKind.AncestryFeature,
  ContentKind.Ancestry,
  ContentKind.Heritage,
  ContentKind.Class,
  ContentKind.Deity,
];

/** The tags of the class features a class dedication offers as a pick: Bard Dedication's muses, Druid Dedication's orders. */
const DEDICATION_OPTION_TAGS: ReadonlySet<string> = new Set(['bard-muse', 'druid-order']);

/** A muse is named with its kind, "warrior muse", and an order by its name, "storm order". */
const MUSE_TAG = 'bard-muse';
const MUSE_SUFFIX = ' muse';

/** The statistics a rank prerequisite names: skills, Lores and Perception. */
const RANKED_SELECTOR = /^(?:skill:|perception$)/u;

/** A name with a class in brackets: "incredible companion (druid)". */
const VARIANT_NAME = /^(?<base>.+) \([^()]+\)$/u;

/**
 * The kinds whose `GrantItem` of an action says the character has that action: a feat, a feature, an ancestry, heritage
 * or class. An effect or an item that grants one for a while is no prerequisite.
 */
const GRANTER_KINDS: ReadonlySet<ContentKind> = new Set([
  ContentKind.Feat,
  ContentKind.ClassFeature,
  ContentKind.AncestryFeature,
  ContentKind.Ancestry,
  ContentKind.Heritage,
  ContentKind.Class,
]);

/** An entry a prerequisite can name: its kind and the option its kind sets on the character. */
export interface NamedEntry {
  readonly kind: ContentKind;
  readonly option: RollOption;
}

/** Entries a prerequisite can name, by lowercase name, and the statistic selectors ranks are read from. */
export interface PrerequisiteNames {
  readonly entries: ReadonlyMap<string, ReadonlyArray<NamedEntry>>;
  /**
   * Entries whose name has a class in brackets, by the name without it: "incredible companion" is Incredible Companion
   * (Druid) and Incredible Companion (Ranger), either of which meets it.
   */
  readonly variants: ReadonlyMap<string, ReadonlyArray<NamedEntry>>;
  readonly statistics: ReadonlyMap<string, string>;
  /**
   * Class features and actions by name, with the options that say a character has one: a class feature's own
   * `feature:<slug>`, and for an action (Spellstrike, Envenom) the option of each feat or feature that grants it
   * (Spellstriker, Innate Venom). A feature a class offers as a pick is named with its kind too: "ruffian racket",
   * "sparkling targe hybrid study", "paladin cause", from its tag (`rogue-racket`). Read only where no feat, ancestry,
   * heritage, class or deity has the name (E24).
   */
  readonly features: ReadonlyMap<string, ReadonlyArray<RollOption>>;
}

/** Lowercase, straight apostrophes, single spaces, no closing full stop. */
export function normalise(words: string): string {
  return words.replaceAll('’', "'").replaceAll(/\s+/gu, ' ').trim().replace(/\.$/u, '').toLowerCase();
}

/** Adds `named` under `name`, once. */
function addNamed(names: Map<string, Array<NamedEntry>>, name: string, named: NamedEntry): void {
  const known = names.get(name) ?? [];

  if (!known.some(({ option }) => option === named.option)) {
    names.set(name, [...known, named]);
  }
}

/** Whether `entry` is a class feature a class dedication offers as a pick. */
function isDedicationOption(entry: ContentEntry): boolean {
  return (
    entry.kind === ContentKind.ClassFeature && (entry.data.tags ?? []).some((tag) => DEDICATION_OPTION_TAGS.has(tag))
  );
}

/** Whether `entry` is one of Bard Dedication's muses. */
function isMuse(entry: ContentEntry): boolean {
  return entry.kind === ContentKind.ClassFeature && (entry.data.tags ?? []).some((tag) => tag === MUSE_TAG);
}

/** The option `entry` sets as a kind a prerequisite names; undefined for any other kind. */
function namedEntry(entry: ContentEntry): NamedEntry | undefined {
  const named = entry.kind === ContentKind.ClassFeature ? isDedicationOption(entry) : NAMED_KINDS.includes(entry.kind);
  const option = named ? kindOption(entry.kind, slugName(entry.slug)) : undefined;

  return option === undefined ? undefined : { kind: entry.kind, option };
}

/** The selector of a statistic a rank prerequisite names; undefined for any other entry. */
function rankedSelector(entry: ContentEntry): string | undefined {
  return entry.kind === ContentKind.Statistic && RANKED_SELECTOR.test(entry.data.selector)
    ? entry.data.selector
    : undefined;
}

/** The maps a pass fills while it indexes entries. */
interface NameIndex {
  readonly entries: Map<string, Array<NamedEntry>>;
  readonly variants: Map<string, Array<NamedEntry>>;
  readonly statistics: Map<string, string>;
}

/** The static ids `entry`'s `GrantItem`s give; a granted choice names no entry of its own. */
function grantedIds(entry: ContentEntry): ReadonlyArray<ContentId> {
  return entry.rules.flatMap((element) =>
    element.key === RuleElementKey.GrantItem && typeof element.item === 'string' ? [element.item] : [],
  );
}

/**
 * The words a tag adds after a feature's name, for a tag of the form `<class>-<kind>`: `racket` for `rogue-racket`,
 * `hybrid study` for `magus-hybrid-study`. Undefined for a tag that names no class.
 */
function tagKindWords(tag: string, classes: ReadonlySet<string>): string | undefined {
  const split = tag.indexOf('-');

  return split > 0 && classes.has(tag.slice(0, split)) ? tag.slice(split + 1).replaceAll('-', ' ') : undefined;
}

/** Adds `option` under `name`, once. */
function addOption(names: Map<string, Array<RollOption>>, name: string, option: RollOption): void {
  const known = names.get(name) ?? [];

  if (!known.includes(option)) {
    names.set(name, [...known, option]);
  }
}

/** Class features and actions by name, with the options that say a character has one (`PrerequisiteNames.features`). */
function featureNames(entries: ReadonlyArray<ContentEntry>): ReadonlyMap<string, ReadonlyArray<RollOption>> {
  const classes = new Set(
    entries.flatMap((entry) => (entry.kind === ContentKind.Class ? [String(slugName(entry.slug))] : [])),
  );
  const actions = new Map(
    entries.flatMap((entry) => (entry.kind === ContentKind.Action ? [[entry.id, normalise(entry.name)] as const] : [])),
  );
  const features = new Map<string, Array<RollOption>>();

  for (const entry of entries) {
    if (entry.kind === ContentKind.ClassFeature) {
      const option = kindOption(entry.kind, slugName(entry.slug));
      const name = normalise(entry.name);

      if (option !== undefined) {
        addOption(features, name, option);

        for (const words of (entry.data.tags ?? []).flatMap((tag) => tagKindWords(tag, classes) ?? [])) {
          if (!name.endsWith(` ${words}`)) {
            addOption(features, `${name} ${words}`, option);
          }
        }
      }
    }

    const granter = GRANTER_KINDS.has(entry.kind) ? kindOption(entry.kind, slugName(entry.slug)) : undefined;

    for (const id of granter === undefined ? [] : grantedIds(entry)) {
      const action = actions.get(id);

      if (action !== undefined && granter !== undefined) {
        addOption(features, action, granter);
      }
    }
  }

  return features;
}

/** Adds `named` under the name of `entry`, and of a muse under "warrior muse" too. */
function addNamedKind(names: Map<string, Array<NamedEntry>>, entry: ContentEntry, named: NamedEntry): void {
  const name = normalise(entry.name);
  addNamed(names, name, named);

  if (isMuse(entry)) {
    addNamed(names, `${name}${MUSE_SUFFIX}`, named);
  }
}

/** Indexes `entry` by its name: as a named kind, under its name without brackets too, or as a ranked statistic. */
function index(names: NameIndex, entry: ContentEntry): void {
  const name = normalise(entry.name);
  const selector = rankedSelector(entry);

  if (selector !== undefined) {
    names.statistics.set(name, selector);
  }

  const named = namedEntry(entry);

  if (named === undefined) {
    return;
  }

  addNamedKind(names.entries, entry, named);
  const base = VARIANT_NAME.exec(name)?.groups?.['base'];

  if (base !== undefined) {
    addNamed(names.variants, base, named);
  }
}

/** What a prerequisite can name among `entries`, built once for a whole pass. */
export function prerequisiteNames(entries: ReadonlyArray<ContentEntry>): PrerequisiteNames {
  const names: NameIndex = { entries: new Map(), variants: new Map(), statistics: new Map() };

  for (const entry of entries) {
    index(names, entry);
  }

  return { ...names, features: featureNames(entries) };
}
