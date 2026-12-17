// oxlint-disable import/max-dependencies -- the picks a slot read watches are its own, read here with the rest of the slot reads
import { grantLookup, resolveGrants } from '@pioneer/rules/grants';
import type { ContentLookup, GrantResolution, GrantRoot, OwnedItem, RootSlotDefinition } from '@pioneer/rules/grants';
import type { NamespaceTable } from '@pioneer/rules/predicate';
import type { ChoiceValue, ContentRegistry, VariantRuleEntry } from '@pioneer/rules/rule-elements';
import { LEGACY_CONTENT_VARIANT, Level, VariantStructure } from '@pioneer/rules/sdk';
import type { AttributeModifiers, CompanionKind, ContentId, RollOption, SlotKey } from '@pioneer/rules/sdk';

import { attributeModifiers, boostContent, boostSets } from './attribute-boosts';
import type { BoostContent } from './attribute-boosts';
import type { CharacterDocument } from './character-document';
import { characterRootSlots, variantGrantRoots } from './character-slots';
import { documentSkills } from './custom-lore';
import { familiarAbilityContent } from './familiar-ability-content';
import type { FamiliarAbilityContent } from './familiar-ability-content';
import { companionTiersOfPicks, featContent } from './feat-content';
import type { FeatContent } from './feat-content';
import { itemContent } from './inventory-content';
import type { ItemContent } from './inventory-content';
import { runeContent } from './item-runes';
import type { RuneContent } from './item-runes';
import { languageContent } from './language-content';
import type { LanguageContent } from './language-content';
import type { LanguageReads } from './language-levels';
import { masterAbilityRoots } from './master-ability-roots';
import { ownedItems } from './owned-items';
import type { PreparedReads } from './prepared-spells';
import { skillContent } from './skill-content';
import type { SkillContent } from './skill-content';
import type { GrantsAt } from './skill-grants';
import type { SkillReads } from './skill-training';
import { spellContent } from './spell-content';
import type { SpellContent } from './spell-content';
import { pickMap } from './tracked-choices';

/**
 * The content a slot's offer is read from: entries by id and kind, how roll option namespaces read, and the boosts
 * of each ancestry, background and class, the skills and Lores a skill slot offers, the languages, the spells a
 * prepared slot offers and the feats a feat slot offers.
 */
export interface SlotContent {
  readonly lookup: ContentLookup;
  readonly namespaces: NamespaceTable;
  /** The slots the character has itself: the second class's too while Dual Class is in force. */
  readonly rootSlots: ReadonlyArray<RootSlotDefinition>;
  /** The variant rules in force that add slots of their own (Free Archetype's feat slots), as grant roots. */
  readonly variantRoots: ReadonlyArray<GrantRoot>;
  readonly boosts: BoostContent;
  readonly skills: SkillContent;
  readonly languages: LanguageContent;
  readonly spells: SpellContent;
  readonly feats: FeatContent;
  /** The roll options a roll supplies (an initiative roll's), which the facts every predicate reads include. */
  readonly situation?: ReadonlyArray<RollOption> | undefined;
  /** The kinds of companion the character has live (ADR-0079). */
  readonly companions?: ReadonlyArray<CompanionKind> | undefined;
  /** The kinds whose companion is present and active, when the caller knows play state; each live kind otherwise. */
  readonly presentCompanions?: ReadonlyArray<CompanionKind> | undefined;
  /** The species of each animal companion that is supporting, whose Support Benefit applies to the master's rules. */
  readonly supportingSpecies?: ReadonlyArray<ContentId> | undefined;
  /** The familiar and master abilities the loaded packs offer, which the day's ability slots take. */
  readonly familiarAbilities?: FamiliarAbilityContent | undefined;
  /** The items the loaded packs offer, which the character's inventory is read against; none when absent. */
  readonly items?: ItemContent | undefined;
  /** The runes the loaded packs offer, which a shifting weapon's property runes are read against; none when absent. */
  readonly runes?: RuneContent | undefined;
}

/** Whether a variant in force declares `structure`: the free boosts a level at a time, the apex increase. */
function hasStructure(variants: ReadonlyArray<VariantRuleEntry>, structure: VariantStructure): boolean {
  return variants.some(({ definition }) => definition.structure?.includes(structure) === true);
}

/**
 * The slot content a registry gives, for a character with `variants` in force. Legacy content is on while its variant
 * rule is in force, or when `legacyContent` says so: an import reads a build for what it holds, whatever the table allows.
 */
export function slotContent(
  registry: ContentRegistry,
  variants: ReadonlyArray<VariantRuleEntry> = [],
  legacyContent = variants.some((variant) => variant.id === LEGACY_CONTENT_VARIANT),
): SlotContent {
  const rootSlots = characterRootSlots(variants);
  const lookup = grantLookup(registry, legacyContent);

  return {
    lookup,
    namespaces: registry.rollOptionNamespaces(),
    rootSlots,
    variantRoots: variantGrantRoots(variants),
    boosts: boostContent(registry, {
      rootSlots,
      lookup: () => lookup,
      gradual: hasStructure(variants, VariantStructure.GradualBoosts),
      apex: hasStructure(variants, VariantStructure.ApexBoost),
    }),
    skills: skillContent(registry),
    languages: languageContent(registry),
    spells: spellContent(registry),
    feats: featContent(registry),
    familiarAbilities: familiarAbilityContent(registry),
    items: itemContent(registry),
    runes: runeContent(registry),
  };
}

/** What slots are read against: the character's picks and the content. */
export interface SlotContext extends SlotContent {
  readonly picks: ReadonlyMap<SlotKey, ChoiceValue>;
  /** The items the character owns, which a `ChoiceSet` over owned items offers. */
  readonly owned?: ReadonlyArray<OwnedItem> | undefined;
  /** The character's attribute modifiers at a level, which the engine sets `attribute:str:mod:2` from. */
  readonly modifiersAt?: ((level: Level) => AttributeModifiers) | undefined;
}

/** The character's grants at `level` over `picks`, with its own slots as roots. */
export function resolveSlotsAt(
  level: Level,
  {
    picks,
    lookup,
    namespaces,
    rootSlots,
    variantRoots,
    modifiersAt,
    companions,
    presentCompanions,
    familiarAbilities,
    owned = [],
  }: SlotContext,
): GrantResolution {
  const masterAbilities = masterAbilityRoots({ picks, familiarAbilities, companions, present: presentCompanions });

  return resolveGrants({
    roots: [...variantRoots, ...masterAbilities],
    lookup,
    level,
    attributes: modifiersAt?.(level),
    companions,
    companionTiers: companionTiersOfPicks(picks),
    situation: [],
    picks,
    owned,
    toggles: new Map(),
    rootSlots,
    namespaces,
  });
}

/** The character's picks, by slot. */
export function picksOf(document: CharacterDocument): ReadonlyMap<SlotKey, ChoiceValue> {
  return pickMap(document.build.choices);
}

/**
 * The character's attribute modifiers at each level, each worked out once for the boost sets in play there: the
 * modifiers change only at the levels a set of boosts comes in.
 */
export function attributesAt(document: CharacterDocument, content: SlotContent): (level: Level) => AttributeModifiers {
  let sets: ReadonlyArray<Level> | undefined = undefined;
  const bySetCount = new Map<number, AttributeModifiers>();

  return (level) => {
    sets ??= boostSets(document, content.boosts).map((set) => set.level);
    const setCount = sets.filter((each) => each <= level).length;
    const known = bySetCount.get(setCount) ?? attributeModifiers({ ...document, level }, content.boosts);
    bySetCount.set(setCount, known);

    return known;
  };
}

/**
 * `content` read for a character that has a live companion of each of `companions` (ADR-0079); `present` names those
 * that are with the character and active, each one when the caller has no play state to read.
 */
export function withCompanions(
  content: SlotContent,
  companions: ReadonlyArray<CompanionKind>,
  present?: ReadonlyArray<CompanionKind>,
): SlotContent {
  if (companions.length === 0) {
    return content;
  }

  return present === undefined ? { ...content, companions } : { ...content, companions, presentCompanions: present };
}

/** `content` read for a character whose animal companions of `species` are supporting: their Support Benefits are in play. */
export function withSupporting(content: SlotContent, species: ReadonlyArray<ContentId>): SlotContent {
  return species.length === 0 ? content : { ...content, supportingSpecies: species };
}

/** `content` over `picks` (the character's own unless given) with its attribute modifiers, which the engine sets facts from. */
export function slotContextOf(
  document: CharacterDocument,
  content: SlotContent,
  picks: ReadonlyMap<SlotKey, ChoiceValue> = picksOf(document),
): SlotContext {
  return {
    ...content,
    picks,
    modifiersAt: attributesAt(document, content),
    owned: ownedItems(document.inventory, content.items ?? new Map()),
  };
}

/** The character's grants at `level` over every pick it holds, with its attribute modifiers there. */
function resolveWithAttributes(document: CharacterDocument, content: SlotContent, level: Level): GrantResolution {
  return resolveSlotsAt(level, slotContextOf(document, content));
}

/** Grants already resolved, by content, document and level: documents and content are never changed in place. */
const RESOLVED = new WeakMap<SlotContent, WeakMap<CharacterDocument, Map<Level, GrantResolution>>>();

function resolvedFor(document: CharacterDocument, content: SlotContent): Map<Level, GrantResolution> {
  const byDocument = RESOLVED.get(content) ?? new WeakMap<CharacterDocument, Map<Level, GrantResolution>>();
  RESOLVED.set(content, byDocument);
  const resolved = byDocument.get(document) ?? new Map<Level, GrantResolution>();
  byDocument.set(document, resolved);

  return resolved;
}

/** Hands the grants resolved for `from` to `to`, a document with the same picks, so they are not resolved again. */
export function shareResolutions(from: CharacterDocument, to: CharacterDocument, content: SlotContent): void {
  const shared = resolvedFor(to, content);

  for (const [level, resolution] of resolvedFor(from, content)) {
    shared.set(level, resolution);
  }
}

/**
 * What skill slots read: the skills and boosts content, and the character's grants at each level, each resolved once
 * for the same content and document, however many reads ask.
 */
export function skillReads(document: CharacterDocument, content: SlotContent): SkillReads {
  const resolved = resolvedFor(document, content);

  const grantsAt: GrantsAt = (level) => {
    const resolution = resolved.get(level) ?? resolveWithAttributes(document, content, level);
    resolved.set(level, resolution);

    return resolution;
  };

  return { skills: documentSkills(document, content.skills), boosts: content.boosts, grantsAt };
}

/** What language slots read: the languages content and namespaces, and the skill reads, grants resolved once. */
export function languageReads(document: CharacterDocument, content: SlotContent): LanguageReads {
  return { languages: content.languages, namespaces: content.namespaces, skills: skillReads(document, content) };
}

/**
 * What prepared slots read: the spells, and the character's grants at `at` (its level unless a later one is asked) over
 * every pick it holds.
 */
export function preparedReads(
  document: CharacterDocument,
  content: SlotContent,
  at: Level = Level.parse(document.level),
): PreparedReads {
  const resolved = resolvedFor(document, content);
  const resolution = resolved.get(at) ?? resolveWithAttributes(document, content, at);
  resolved.set(at, resolution);

  return { spells: content.spells, resolution, lookup: content.lookup };
}
