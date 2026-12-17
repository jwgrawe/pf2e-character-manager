import { ReferencePath } from '@pioneer/rules/formula';
import type { ValueOf } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { AttributeSchema } from './attribute';
import type { Attribute } from './attribute';
import type { FoundryReferencePattern } from './foundry-reference';
import { RulesMessage } from './messages';
import { Selector } from './selector';

/*
 * The formula reference vocabulary (ADR-0016): every `@` path a stored formula may use and what it means; the Foundry
 * spellings the importer translates are in `foundry-reference.ts`. `docs/architecture/rules-engine.md` ("Formula
 * references") documents the same list.
 */

/**
 * Whose value a reference reads: the character's, the item the rule element sits on, or the weapon or spellcasting
 * entry a statistic derived per source is derived for.
 */
export const ReferenceScope = { Actor: 'actor', Item: 'item', Weapon: 'weapon', Spellcasting: 'spellcasting' } as const;

export type ReferenceScope = ValueOf<typeof ReferenceScope>;

export const ReferenceKind = {
  Level: 'level',
  AttributeModifier: 'attribute-modifier',
  CappedDexterity: 'capped-dexterity',
  KeyAttributeModifier: 'key-attribute-modifier',
  AncestryHitPoints: 'ancestry-hit-points',
  AncestrySpeed: 'ancestry-speed',
  ClassHitPoints: 'class-hit-points',
  ProficiencyBonus: 'proficiency-bonus',
  ProficiencyRank: 'proficiency-rank',
  Statistic: 'statistic',
  ItemLevel: 'item-level',
  ItemValue: 'item-value',
  ItemOriginLevel: 'item-origin-level',
  ItemRank: 'item-rank',
  Flag: 'flag',
  WeaponAttributeModifier: 'weapon-attribute-modifier',
  WeaponDamageModifier: 'weapon-damage-modifier',
  WeaponProficiencyBonus: 'weapon-proficiency-bonus',
  SpellcastingAttributeModifier: 'spellcasting-attribute-modifier',
  SpellcastingProficiencyBonus: 'spellcasting-proficiency-bonus',
} as const;

export type ReferenceKind = ValueOf<typeof ReferenceKind>;

/** A reference the catalogue knows, with the values its placeholders took. */
export type KnownReference =
  | { readonly kind: typeof ReferenceKind.Level }
  | { readonly kind: typeof ReferenceKind.AttributeModifier; readonly attribute: Attribute }
  | { readonly kind: typeof ReferenceKind.CappedDexterity }
  | { readonly kind: typeof ReferenceKind.KeyAttributeModifier }
  | { readonly kind: typeof ReferenceKind.AncestryHitPoints }
  | { readonly kind: typeof ReferenceKind.AncestrySpeed }
  | { readonly kind: typeof ReferenceKind.ClassHitPoints }
  | { readonly kind: typeof ReferenceKind.ProficiencyBonus; readonly selector: Selector }
  | { readonly kind: typeof ReferenceKind.ProficiencyRank; readonly selector: Selector }
  | { readonly kind: typeof ReferenceKind.Statistic; readonly selector: Selector }
  | { readonly kind: typeof ReferenceKind.ItemLevel }
  | { readonly kind: typeof ReferenceKind.ItemValue }
  | { readonly kind: typeof ReferenceKind.ItemOriginLevel }
  | { readonly kind: typeof ReferenceKind.ItemRank }
  | { readonly kind: typeof ReferenceKind.Flag; readonly flag: FlagName }
  | SourceReference;

/** The kinds that read a weapon or a spellcasting entry: only a statistic derived per that source has one. */
const SOURCE_KINDS = [
  ReferenceKind.WeaponAttributeModifier,
  ReferenceKind.WeaponDamageModifier,
  ReferenceKind.WeaponProficiencyBonus,
  ReferenceKind.SpellcastingAttributeModifier,
  ReferenceKind.SpellcastingProficiencyBonus,
] as const;

type SourceReferenceKind = (typeof SOURCE_KINDS)[number];

/** A reference to the weapon or spellcasting entry a statistic derived per source is derived for. */
export interface SourceReference {
  readonly kind: SourceReferenceKind;
}

const SOURCE_KIND_SET: ReadonlySet<ReferenceKind> = new Set(SOURCE_KINDS);

export function isSourceReference(known: KnownReference): known is SourceReference {
  return SOURCE_KIND_SET.has(known.kind);
}

/**
 * A path as the catalogue writes it, without its `@`: dotted segments, placeholders in angle brackets
 * (`attr.<attribute>`). A placeholder takes one segment, except `<selector>`, which takes the rest of the path: a
 * selector with its colons written as dots, since references have no colons (`prof.save.fortitude` for
 * `save:fortitude`).
 */
export const ReferencePattern = z.string().brand<'ReferencePattern'>();

export type ReferencePattern = z.infer<typeof ReferencePattern>;

/** The message key that describes a reference's value. */
type ReferenceMeaning = ValueOf<typeof RulesMessage>;

export interface ReferenceDefinition {
  readonly pattern: ReferencePattern;
  readonly scope: ReferenceScope;
  readonly meaning: ReferenceMeaning;
}

function reference(
  pattern: z.input<typeof ReferencePattern>,
  scope: ReferenceScope,
  meaning: ReferenceMeaning,
): ReferenceDefinition {
  return { pattern: ReferencePattern.parse(pattern), scope, meaning };
}

const ACTOR = ReferenceScope.Actor;
const ITEM = ReferenceScope.Item;
const WEAPON = ReferenceScope.Weapon;
const SPELLCASTING = ReferenceScope.Spellcasting;

/** Every reference a stored formula may use, by kind. */
export const REFERENCE_CATALOGUE: Readonly<Record<ReferenceKind, ReferenceDefinition>> = {
  [ReferenceKind.Level]: reference('level', ACTOR, RulesMessage.ReferenceLevel),
  [ReferenceKind.AttributeModifier]: reference('attr.<attribute>', ACTOR, RulesMessage.ReferenceAttributeModifier),
  [ReferenceKind.CappedDexterity]: reference('attr.dex.capped', ACTOR, RulesMessage.ReferenceCappedDexterity),
  [ReferenceKind.KeyAttributeModifier]: reference('attr.key', ACTOR, RulesMessage.ReferenceKeyAttributeModifier),
  [ReferenceKind.AncestryHitPoints]: reference('ancestry.hp', ACTOR, RulesMessage.ReferenceAncestryHitPoints),
  [ReferenceKind.AncestrySpeed]: reference('ancestry.speed', ACTOR, RulesMessage.ReferenceAncestrySpeed),
  [ReferenceKind.ClassHitPoints]: reference('class.hp', ACTOR, RulesMessage.ReferenceClassHitPoints),
  [ReferenceKind.ProficiencyBonus]: reference('prof.<selector>', ACTOR, RulesMessage.ReferenceProficiencyBonus),
  [ReferenceKind.ProficiencyRank]: reference('rank.<selector>', ACTOR, RulesMessage.ReferenceProficiencyRank),
  [ReferenceKind.Statistic]: reference('stat.<selector>', ACTOR, RulesMessage.ReferenceStatistic),
  [ReferenceKind.ItemLevel]: reference('item.level', ITEM, RulesMessage.ReferenceItemLevel),
  [ReferenceKind.ItemValue]: reference('item.value', ITEM, RulesMessage.ReferenceItemValue),
  [ReferenceKind.ItemOriginLevel]: reference('item.origin.level', ITEM, RulesMessage.ReferenceItemOriginLevel),
  [ReferenceKind.ItemRank]: reference('item.rank', ITEM, RulesMessage.ReferenceItemRank),
  [ReferenceKind.Flag]: reference('flag.<flag>', ACTOR, RulesMessage.ReferenceFlag),
  [ReferenceKind.WeaponAttributeModifier]: reference(
    'weapon.attr',
    WEAPON,
    RulesMessage.ReferenceWeaponAttributeModifier,
  ),
  [ReferenceKind.WeaponDamageModifier]: reference('weapon.damage', WEAPON, RulesMessage.ReferenceWeaponDamageModifier),
  [ReferenceKind.WeaponProficiencyBonus]: reference(
    'weapon.prof',
    WEAPON,
    RulesMessage.ReferenceWeaponProficiencyBonus,
  ),
  [ReferenceKind.SpellcastingAttributeModifier]: reference(
    'spellcasting.attr',
    SPELLCASTING,
    RulesMessage.ReferenceSpellcastingAttributeModifier,
  ),
  [ReferenceKind.SpellcastingProficiencyBonus]: reference(
    'spellcasting.prof',
    SPELLCASTING,
    RulesMessage.ReferenceSpellcastingProficiencyBonus,
  ),
};

/** An actor flag Foundry rules set and read by name: `consumeFear`, or `corrosiveBody.rank` for a nested one. */
const FlagName = z.string().brand<'FlagName'>();

type FlagName = z.infer<typeof FlagName>;

/** One dotted segment of a path or pattern: `attr`, `dex`, `<attribute>`. */
const PathSegment = z.string().brand<'PathSegment'>();

type PathSegment = z.infer<typeof PathSegment>;

const SEPARATOR = '.';
const SELECTOR_SEPARATOR = ':';

/** The placeholder that takes the rest of the path. */
const REST = PathSegment.parse('<selector>');
const FLAG = PathSegment.parse('<flag>');
const RESTS: ReadonlySet<PathSegment> = new Set([REST, FLAG]);
const ATTRIBUTE = PathSegment.parse('<attribute>');
const PLACEHOLDER = /^<[a-z]+>$/u;

/** What each placeholder took, by placeholder (`<attribute>`): one segment, or the rest of the path for `<selector>` and `<flag>`. */
type Captures = ReadonlyMap<PathSegment, ReadonlyArray<PathSegment>>;

function segments(path: ReferencePath | ReferencePattern | FoundryReferencePattern): Array<PathSegment> {
  return path.split(SEPARATOR).map((segment) => PathSegment.parse(segment));
}

function isPlaceholder(segment: PathSegment): boolean {
  return PLACEHOLDER.test(segment);
}

/** Whether one path segment fits one pattern segment, recording what a placeholder took. */
function fits(
  wanted: PathSegment,
  taken: PathSegment | undefined,
  captures: Map<PathSegment, Array<PathSegment>>,
): boolean {
  if (taken === undefined) {
    return false;
  }

  if (isPlaceholder(wanted)) {
    captures.set(wanted, [taken]);

    return true;
  }

  return wanted === taken;
}

/** The placeholders' values when `path` fits `pattern`, or undefined. The rest placeholder (`<selector>`, `<flag>`) comes last and takes one or more. */
export function match(pattern: ReferencePattern | FoundryReferencePattern, path: ReferencePath): Captures | undefined {
  const wanted = segments(pattern);
  const given = segments(path);
  const restAt = wanted.findIndex((segment) => RESTS.has(segment));
  const fixed = restAt === -1 ? wanted : wanted.slice(0, restAt);
  const lengthFits = restAt === -1 ? given.length === wanted.length : given.length > restAt;
  const captures = new Map<PathSegment, Array<PathSegment>>();
  const rest = wanted[restAt];

  if (rest !== undefined) {
    captures.set(rest, given.slice(restAt));
  }

  return lengthFits && fixed.every((segment, index) => fits(segment, given[index], captures)) ? captures : undefined;
}

function captured(captures: Captures, placeholder: PathSegment): ReadonlyArray<PathSegment> {
  return captures.get(placeholder) ?? [];
}

function attributeReference(captures: Captures): KnownReference | undefined {
  const attribute = AttributeSchema.safeParse(captured(captures, ATTRIBUTE).join(SEPARATOR));

  return attribute.success ? { kind: ReferenceKind.AttributeModifier, attribute: attribute.data } : undefined;
}

function flagIn(captures: Captures): FlagName {
  return FlagName.parse(captured(captures, FLAG).join(SEPARATOR));
}

function selectorIn(captures: Captures): Selector | undefined {
  const selector = Selector.safeParse(captured(captures, REST).join(SELECTOR_SEPARATOR));

  return selector.success ? selector.data : undefined;
}

/** The kinds whose pattern has no placeholder, so a path that fits one names it. */
const PLAIN_KINDS = [
  ReferenceKind.Level,
  ReferenceKind.CappedDexterity,
  ReferenceKind.KeyAttributeModifier,
  ReferenceKind.AncestryHitPoints,
  ReferenceKind.AncestrySpeed,
  ReferenceKind.ClassHitPoints,
  ReferenceKind.ItemLevel,
  ReferenceKind.ItemValue,
  ReferenceKind.ItemOriginLevel,
  ReferenceKind.ItemRank,
  ReferenceKind.WeaponAttributeModifier,
  ReferenceKind.WeaponDamageModifier,
  ReferenceKind.WeaponProficiencyBonus,
  ReferenceKind.SpellcastingAttributeModifier,
  ReferenceKind.SpellcastingProficiencyBonus,
] as const;

type PlainKind = (typeof PLAIN_KINDS)[number];

const PLAIN_KIND_SET: ReadonlySet<ReferenceKind> = new Set(PLAIN_KINDS);

function isPlainKind(kind: ReferenceKind): kind is PlainKind {
  return PLAIN_KIND_SET.has(kind);
}

/** The reference a path names once it fits a kind's pattern, or undefined when a placeholder took a bad value. */
function referenceOf(kind: ReferenceKind, captures: Captures): KnownReference | undefined {
  if (isPlainKind(kind)) {
    return { kind };
  }

  switch (kind) {
    case ReferenceKind.AttributeModifier: {
      return attributeReference(captures);
    }

    case ReferenceKind.Flag: {
      return { kind, flag: flagIn(captures) };
    }

    case ReferenceKind.ProficiencyBonus:
    case ReferenceKind.ProficiencyRank:
    case ReferenceKind.Statistic: {
      const selector = selectorIn(captures);

      return selector === undefined ? undefined : { kind, selector };
    }

    default: {
      return kind satisfies never;
    }
  }
}

const KINDS: ReadonlyArray<ReferenceKind> = Object.values(ReferenceKind);

/** What a reference path means in Pioneer's vocabulary, or undefined when the catalogue has no such path. */
export function knownReference(path: ReferencePath): KnownReference | undefined {
  for (const kind of KINDS) {
    const captures = match(REFERENCE_CATALOGUE[kind].pattern, path);
    const known = captures === undefined ? undefined : referenceOf(kind, captures);

    if (known !== undefined) {
      return known;
    }
  }

  return undefined;
}

/** The pattern with each placeholder replaced by what it took. */
export function fill(pattern: ReferencePattern, captures: Captures): ReferencePath {
  const filled = segments(pattern).flatMap((segment) =>
    isPlaceholder(segment) ? captured(captures, segment) : segment,
  );

  return ReferencePath.parse(filled.join(SEPARATOR));
}
