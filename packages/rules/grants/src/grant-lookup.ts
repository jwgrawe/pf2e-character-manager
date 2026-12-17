import type {
  ContentEntry,
  ContentPack,
  ContentRegistry,
  PackAncestry,
  VariantRuleDefinition,
} from '@pioneer/rules/rule-elements';
import {
  ContentId,
  contentId,
  ContentKind,
  effectiveLicense,
  isLegacyLicense,
  Rarity,
  RollOption,
  slugName,
} from '@pioneer/rules/sdk';
import type { ContentLicense, Trait } from '@pioneer/rules/sdk';

import type { ContentLookup, EntryFacts, GrantEntry } from './grant-entry';
import { heldEntry, lazyEntry, lookupOf } from './held-entries';
import type { HeldEntry } from './held-entries';
import { memoizedLookup } from './lookup-cache';
import { isHeldBack } from './lookup-state';
import type { LookupState } from './lookup-state';
import { lazyReplacements } from './replacements';

/**
 * The kinds grants read from the registry's envelope entries (`otherEntries`): those a character picks in a root slot,
 * the class features a class grants by level, feats, which a background or class grants by `GrantItem`, and the
 * items a character carries, which are roots while they are worn, held or invested, and conditions, roots while they
 * last (encumbered, while a character carries too much), the property runes etched onto those items, and actions, which
 * a feat, item or condition grants by `GrantItem`, and the species an animal companion feat offers.
 */
const ENVELOPE_KINDS: ReadonlySet<ContentKind> = new Set([
  ContentKind.Action,
  ContentKind.AncestryFeature,
  ContentKind.Archetype,
  ContentKind.Armor,
  ContentKind.Background,
  ContentKind.Class,
  ContentKind.ClassFeature,
  ContentKind.CompanionSpecies,
  ContentKind.Condition,
  ContentKind.Consumable,
  ContentKind.Deity,
  ContentKind.Effect,
  ContentKind.Environment,
  ContentKind.Equipment,
  ContentKind.Feat,
  ContentKind.Heritage,
  ContentKind.Rune,
  ContentKind.Shield,
  ContentKind.Treasure,
  ContentKind.Weapon,
]);

/** What `entry` belongs to: a heritage's ancestry; nothing for a versatile heritage or any other kind. */
function belongsTo(entry: ContentEntry): Pick<GrantEntry, 'belongsTo'> {
  const ancestry = entry.kind === ContentKind.Heritage ? entry.data.ancestry : undefined;

  return ancestry === undefined ? {} : { belongsTo: ancestry };
}

/** An archetype's dedication and the additional feats it lists; nothing for any other kind. */
function archetypeFields(entry: ContentEntry): Pick<GrantEntry, 'archetype'> {
  return entry.kind === ContentKind.Archetype
    ? { archetype: { dedication: entry.data.dedication, additionalFeats: entry.data.additionalFeats ?? [] } }
    : {};
}

/** Whether a condition carries a value; nothing for any other kind. */
function valued(entry: ContentEntry): Pick<GrantEntry, 'valued'> {
  return entry.kind === ContentKind.Condition ? { valued: entry.data.valued } : {};
}

/** The conditions a condition overrides; nothing for any other kind, or for a condition that overrides none. */
function overrides(entry: ContentEntry): Pick<GrantEntry, 'overrides'> {
  return entry.kind === ContentKind.Condition && entry.data.overrides.length > 0
    ? { overrides: entry.data.overrides }
    : {};
}

/** How often a feat can be taken; nothing for any other kind, or for a feat taken once. */
function maxTakable(entry: ContentEntry): Pick<GrantEntry, 'maxTakable'> {
  const max = entry.kind === ContentKind.Feat ? entry.data.maxTakable : undefined;

  return max === undefined ? {} : { maxTakable: max };
}

/** Where a deity's options go: Foundry's `deity:primary`, as a character has one deity. */
const DEITY_PREFIX = 'deity:primary';

/**
 * What a deity says of its follower, as Foundry pf2e's `DeityPF2e.prepareActorData` sets it under `deity:primary`:
 * its sanctification (`sanctification:can:holy`, or `sanctification:none`), each favoured weapon and each divine
 * font; and, which Foundry keeps elsewhere, each domain, primary (`domain:fire`) or alternate (`alternate-domain:sun`),
 * which Domain Initiate offers (ADR-0050). Foundry's bare `deity` has no namespace, which a Pioneer roll option needs;
 * `deity:primary:<slug>`, which its kind sets, says as much. `self:deity:slug` is left out, as no rule element Pioneer
 * imports reads it.
 *
 * Each divine skill sets `deity:primary:skill:<skill>` too, which Foundry keeps in the actor's data instead, so a
 * cleric's divine skill choice can offer the deity's. Its spells come along for a `DeitySpells` element (ADR-0048).
 */
function deityFields(entry: ContentEntry): Pick<GrantEntry, 'characterOptions' | 'deitySpells'> {
  if (entry.kind !== ContentKind.Deity) {
    return {};
  }

  const { sanctification, weapons, font, skills, spells, domains } = entry.data;

  const sanctified =
    sanctification === undefined
      ? ['sanctification:none']
      : sanctification.what.map((what) => `sanctification:${sanctification.modal}:${what}`);

  const options = [
    ...sanctified,
    ...weapons.map((weapon) => `favored-weapon:${weapon}`),
    ...font.map((each) => `font:${each}`),
    ...skills,
    ...domains.primary.map((domain) => `domain:${domain}`),
    ...domains.alternate.map((domain) => `alternate-domain:${domain}`),
  ];

  const characterOptions = options.map((option) => RollOption.parse(`${DEITY_PREFIX}:${option}`));

  return { characterOptions, deitySpells: spells };
}

/**
 * A deity's domains as a query reads its candidate: `domain:fire` for a primary one and `alternate-domain:sun` for an
 * alternate, under `item:`, so a `ChoiceSet` can offer the deities that grant a domain (Divine Access).
 */
function domainOptions(entry: ContentEntry): Array<RollOption> {
  if (entry.kind !== ContentKind.Deity) {
    return [];
  }

  const { primary, alternate } = entry.data.domains;

  return [
    ...primary.map((domain) => RollOption.parse(`domain:${domain}`)),
    ...alternate.map((domain) => RollOption.parse(`alternate-domain:${domain}`)),
  ];
}

function traitOptions(traits: ReadonlyArray<Trait>): Array<RollOption> {
  return traits.map((trait) => RollOption.parse(`trait:${trait}`));
}

/**
 * The ancestry a heritage belongs to, `ancestry:elf`, which a `ChoiceSet` over heritages filters on
 * (`item:ancestry:elf`); none for another kind or for a versatile heritage. Read from the heritage's own pack.
 */
function ancestryOptions(entry: ContentEntry, pack: ContentPack): Array<RollOption> {
  const id = entry.kind === ContentKind.Heritage ? entry.data.ancestry : undefined;
  const ancestry = id === undefined ? undefined : pack.ancestries.find(({ slug }) => contentId(pack.id, slug) === id);

  return ancestry === undefined ? [] : [RollOption.parse(`ancestry:${slugName(ancestry.slug)}`)];
}

/** A class feature's tags, `tag:cleric-doctrine`, which a subclass's `ChoiceSet` filters on; none for another kind. */
function tagOptions(entry: ContentEntry): Array<RollOption> {
  const tags = entry.kind === ContentKind.ClassFeature ? (entry.data.tags ?? []) : [];

  return tags.map((tag) => RollOption.parse(`tag:${tag}`));
}

/** A feat's category, `category:class`, which a feat slot's query filters on (`item:category:class`); none for another kind. */
function categoryOptions(entry: ContentEntry): Array<RollOption> {
  return entry.kind === ContentKind.Feat ? [RollOption.parse(`category:${entry.data.category}`)] : [];
}

/**
 * `level:<n>` for an entry with a level, which a feat slot's query reads as `item:level` (`{ "lte": ["item:level",
 * "self:level"] }`), as Foundry pf2e sets it; none for an entry without one.
 */
function levelOptions(entry: ContentEntry): Array<RollOption> {
  const level = 'level' in entry ? entry.level : undefined;

  return level === undefined ? [] : [RollOption.parse(`level:${level}`)];
}

/**
 * The facts a list shows of an envelope entry: its level when it has one, rarity, traits, description, whether it is
 * legacy, and whether its pack is unsupported for the character.
 */
function factsOf(entry: ContentEntry, pack: ContentPack, state: LookupState): EntryFacts {
  const level = 'level' in entry ? entry.level : undefined;

  const facts: EntryFacts = {
    rarity: entry.rarity,
    traits: entry.traits,
    description: entry.description,
    ...standingOf(entry, pack, state),
  };

  return level === undefined ? facts : { ...facts, level };
}

/** Whether an entry is legacy, held back, and replaced: what its facts say of where it stands for the character. */
function standingOf(
  entry: { readonly id: ContentId; readonly license?: ContentLicense | undefined },
  pack: ContentPack,
  state: LookupState,
): Pick<EntryFacts, 'legacy' | 'replacedBy' | 'unsupported'> {
  const replacedBy = state.replacements().get(entry.id) ?? [];

  const standing: { -readonly [Key in 'legacy' | 'replacedBy' | 'unsupported']?: EntryFacts[Key] } = {};

  if (isLegacyLicense(effectiveLicense(entry, pack.manifest))) {
    standing.legacy = true;
  }

  if (isHeldBack(entry, pack, state)) {
    standing.unsupported = true;
  }

  if (replacedBy.length > 0) {
    standing.replacedBy = replacedBy;
  }

  return standing;
}

/** An ancestry as grants read it, with its rule elements: the ancestry features and feat slots it grants. */
function ancestryEntry(pack: ContentPack, ancestry: PackAncestry, state: LookupState): GrantEntry | undefined {
  const [source, ...sources] = ancestry.sources;

  if (source === undefined) {
    return undefined;
  }

  const id = ContentId.parse(contentId(pack.id, ancestry.slug));

  return {
    id,
    kind: ContentKind.Ancestry,
    slug: slugName(ancestry.slug),
    name: ancestry.name,
    rules: ancestry.rules ?? [],
    sources: [source, ...sources],
    rollOptions: traitOptions(ancestry.traits),
    actorTraits: ancestry.traits,
    facts: { rarity: Rarity.Common, traits: ancestry.traits, description: [], ...standingOf({ id }, pack, state) },
  };
}

/** A background, class, class feature, feat or heritage, read from its envelope with its rule elements. */
function envelopeEntry(entry: ContentEntry, pack: ContentPack, state: LookupState): GrantEntry | undefined {
  const [source, ...sources] = entry.sources;

  if (source === undefined || !ENVELOPE_KINDS.has(entry.kind)) {
    return undefined;
  }

  return {
    id: entry.id,
    kind: entry.kind,
    slug: slugName(entry.slug),
    name: entry.name,
    rules: entry.rules,
    sources: [source, ...sources],
    rollOptions: [
      ...traitOptions(entry.traits),
      ...ancestryOptions(entry, pack),
      ...tagOptions(entry),
      ...categoryOptions(entry),
      ...levelOptions(entry),
      ...domainOptions(entry),
    ],
    facts: factsOf(entry, pack, state),
    ...belongsTo(entry),
    ...archetypeFields(entry),
    ...valued(entry),
    ...overrides(entry),
    ...maxTakable(entry),
    ...deityFields(entry),
  };
}

/** A variant rule as grants read it: the feat slots (`ChoiceSet`s) it adds while it is in force, as Free Archetype does. */
function variantEntry(pack: ContentPack, variant: VariantRuleDefinition): GrantEntry | undefined {
  const [source, ...sources] = variant.sources;

  if (source === undefined) {
    return undefined;
  }

  return {
    id: ContentId.parse(contentId(pack.id, variant.slug)),
    kind: ContentKind.VariantRule,
    slug: slugName(variant.slug),
    name: variant.name,
    rules: variant.rules,
    sources: [source, ...sources],
    rollOptions: [],
  };
}

function heldEnvelope(entry: ContentEntry, pack: ContentPack, state: LookupState): HeldEntry | undefined {
  const read = entry.sources.length > 0 && ENVELOPE_KINDS.has(entry.kind);

  return read ? lazyEntry(entry.id, entry.kind, () => envelopeEntry(entry, pack, state)) : undefined;
}

function packEntries(pack: ContentPack, state: LookupState): Array<HeldEntry> {
  return [
    ...pack.ancestries.flatMap((each) => ancestryEntry(pack, each, state) ?? []).map((each) => heldEntry(each)),
    ...pack.variantRules.flatMap((each) => variantEntry(pack, each) ?? []).map((each) => heldEntry(each)),
    ...pack.otherEntries.flatMap((each) => heldEnvelope(each, pack, state) ?? []),
  ];
}

/**
 * The registry's content as grants read it: ancestries, heritages, backgrounds and classes, the kinds a character
 * picks in its root slots, the class features and feats they grant, and carried items. Other kinds join as the
 * registry holds them. Built once per registry and `legacyContent` (see `memoizedLookup`); lookups are by id and by
 * kind, and an envelope entry is converted when first read. Legacy entries are held back as unsupported unless
 * `legacyContent` says the character has them on.
 */
export function grantLookup(registry: ContentRegistry, legacyContent = false): ContentLookup {
  return memoizedLookup(registry, legacyContent, (unsupported) => {
    const state: LookupState = {
      unsupported,
      legacyContent,
      replacements: lazyReplacements(registry, unsupported),
    };

    return lookupOf(registry.packs.flatMap((pack) => packEntries(pack, state)));
  });
}
