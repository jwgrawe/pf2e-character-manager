import {
  AttributeSchema,
  ContentId,
  MagicTraditionSchema,
  RulesMessage,
  SOURCE_SLUG_MAX,
  SpellPreparation,
  SpellRank,
  uniqueItems,
} from '@pioneer/rules/core';
import type { ValueOf } from '@pioneer/shared/kernel';
import { issueParams, message, Pg } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { ruleElementBase, RuleElementKey, RuleSlug } from './rule-element-base';

export { SpellPreparation } from '@pioneer/rules/core';

const SpellPreparationSchema = z.enum(SpellPreparation);

/** An entry's slug, short enough that its `spell-attack:<slug>` and `spell-dc:<slug>` stay selectors. */
const EntrySourceSlug = RuleSlug.refine(
  (slug) => slug.length <= SOURCE_SLUG_MAX,
  issueParams(message(RulesMessage.SpellcastingSlugLength, { maximum: SOURCE_SLUG_MAX })),
);

/**
 * Gives the character a spellcasting entry: a tradition, the attribute its spell attack and DC read, and how its
 * spells are prepared. Each entry in play has its own `spell-attack:<slug>` and `spell-dc:<slug>`, and makes the
 * character trained in `spellcasting`, the one rank every entry reads; a `Proficiency` element raises it further. Two in play with
 * one slug are one entry. A Pioneer element with no Foundry counterpart: Foundry's spellcasting entries are items the
 * player adds by hand (ADR-0040).
 */
export const SpellcastingEntryElement = z.strictObject({
  key: z.literal(RuleElementKey.SpellcastingEntry),
  slug: EntrySourceSlug,
  tradition: MagicTraditionSchema,
  attribute: AttributeSchema,
  preparation: SpellPreparationSchema,
  ...ruleElementBase,
});

export type SpellcastingEntryElement = z.infer<typeof SpellcastingEntryElement>;

/** The most spell slots of one rank, or cantrips, an entry or pool counts; more is clamped here. */
export const SLOT_COUNT_MAX = 99;

/** How many spell slots or cantrips a `SpellSlots` element adds, or an entry has of one rank. */
export const SlotCount = Pg.smallint().min(1).max(SLOT_COUNT_MAX).brand<'SlotCount'>();

export type SlotCount = z.infer<typeof SlotCount>;

/** The ranks a `SpellSlots` element names besides 1 to 10: cantrips, and the entry's highest rank of slots. */
export const SlotRank = {
  Cantrip: 'cantrip',
  Highest: 'highest',
} as const;

export type SlotRank = ValueOf<typeof SlotRank>;

/**
 * Adds spell slots of one rank, or cantrips, to a spellcasting entry: to its own slots, or to a `pool` of slots kept
 * apart because only some spells go in them (a cleric's divine font, a wizard's curriculum). `highest` is the highest
 * rank below 10th the entry's own slots reach, since 10th-rank slots never take abilities that add slots. Counts add
 * up per entry, pool and rank, so a class's table is one element per rank and level the count changes at, read with
 * level predicates. One for an entry not in play adds nothing. A Pioneer element with no Foundry counterpart, like
 * `SpellcastingEntry` (ADR-0041).
 */
export const SpellSlotsElement = z.strictObject({
  key: z.literal(RuleElementKey.SpellSlots),
  entry: EntrySourceSlug,
  rank: z.union([z.enum(SlotRank), SpellRank]),
  value: SlotCount,
  pool: RuleSlug.optional(),
  ...ruleElementBase,
});

export type SpellSlotsElement = z.infer<typeof SpellSlotsElement>;

/** The most spells a `PoolSpells` element names: a school's curriculum lists about twenty. */
const POOL_SPELLS_MAX = 64;

/**
 * The spells a `pool` of an entry's slots takes (ADR-0045): a divine font's heal or harm, a school's curriculum. A pool
 * slot takes any of them that fits it, a cantrip in a cantrip slot and any other spell in a slot of its rank or higher,
 * heightened; tradition and rarity aside, since the feature names them. Those of every element in play for a pool add
 * up; a pool with none takes nothing. A Pioneer element with no Foundry counterpart, like `SpellSlots`.
 */
export const PoolSpellsElement = z.strictObject({
  key: z.literal(RuleElementKey.PoolSpells),
  entry: EntrySourceSlug,
  pool: RuleSlug,
  spells: z.array(ContentId).min(1).max(POOL_SPELLS_MAX).readonly().check(uniqueItems),
  ...ruleElementBase,
});

export type PoolSpellsElement = z.infer<typeof PoolSpellsElement>;

/**
 * Adds the character's deity's spells to an entry's list (ADR-0048): each goes in the entry's own slots like a spell of
 * its tradition, in a slot of the rank the deity grants it at or higher, heightened, whatever its tradition or rarity.
 * Player Core's Deity (Cleric) gives one for the cleric's entry. One for an entry not in play, or with no deity on the
 * character, adds nothing. A Pioneer element with no Foundry counterpart, like `SpellSlots`.
 */
export const DeitySpellsElement = z.strictObject({
  key: z.literal(RuleElementKey.DeitySpells),
  entry: EntrySourceSlug,
  ...ruleElementBase,
});

export type DeitySpellsElement = z.infer<typeof DeitySpellsElement>;

/** The most spells a `ListSpells` element names: a feat or item adds one or a few. */
const LIST_SPELLS_MAX = 16;

/**
 * Adds spells to a prepared or spontaneous entry's spell list (F1), as if they were spells of its tradition: an
 * ancestry feat that puts a homebrew spell in a wizard's spellbook, a feat that teaches a sorcerer an uncommon spell.
 * Each goes in the entry's own slots like any spell of its list, a cantrip in a cantrip slot and any other spell in a
 * slot of its rank or higher, heightened; whatever its tradition or rarity, since the feature grants the access. It
 * names the entry by `entry`, or every prepared and spontaneous entry of `tradition` (one of the two, never both).
 * Those of every element in play add up, each spell once; one naming no entry in play, or only innate or focus
 * entries, adds nothing. A wizard's spellbook is the arcane list (ADR-0044), so this is how a spell joins it. Like the
 * other spellcasting elements it is read from the build (feats, features, heritage), not from items. A Pioneer element
 * with no Foundry counterpart: Foundry's spellbook is spells the player adds by hand.
 */
export const ListSpellsElement = z
  .strictObject({
    key: z.literal(RuleElementKey.ListSpells),
    entry: EntrySourceSlug.optional(),
    tradition: MagicTraditionSchema.optional(),
    spells: z.array(ContentId).min(1).max(LIST_SPELLS_MAX).readonly().check(uniqueItems),
    ...ruleElementBase,
  })
  .refine((element) => (element.entry === undefined) !== (element.tradition === undefined), {
    ...issueParams(message(RulesMessage.ListSpellsTarget)),
    path: ['entry'],
  });

export type ListSpellsElement = z.infer<typeof ListSpellsElement>;

/**
 * Gives a spontaneous entry signature spells (ADR-0047): one spell of each rank of its slots, picked from its
 * repertoire at that rank, which it casts heightened to any rank of its slots, or lower down to its own rank, without
 * learning each rank apart. With `every`, every spell of the repertoire is a signature spell instead, with nothing to
 * pick: the Animist's apparition spells. One for an entry not in play, or a prepared one, gives none. A Pioneer element
 * with no Foundry counterpart, like `SpellSlots`.
 */
export const SignatureSpellsElement = z.strictObject({
  key: z.literal(RuleElementKey.SignatureSpells),
  entry: EntrySourceSlug,
  every: z.literal(true).optional(),
  ...ruleElementBase,
});

export type SignatureSpellsElement = z.infer<typeof SignatureSpellsElement>;

/** The most spells a `RepertoireSpells` element names: a bloodline grants one per rank, cantrips to 9th. */
const REPERTOIRE_SPELLS_MAX = 10;

/** A spell a feature puts in a repertoire, and the rank it is known at: a cantrip, or 1 to 10. */
export const GrantedSpell = z.strictObject({
  rank: z.union([z.literal(SlotRank.Cantrip), SpellRank]),
  spell: ContentId,
});

export type GrantedSpell = z.infer<typeof GrantedSpell>;

/**
 * Gives a spontaneous entry's repertoire spells it must know (ADR-0062): a sorcerer's bloodline gifts, an oracle's
 * granted spells. Each fills the first free repertoire slot of its rank, once the entry has slots of that rank, so the
 * repertoire is no bigger than its slots; a rank that names several fills its first slots in turn. Those of every
 * element in play for an entry add up. One for an entry not in play, or a prepared, innate or focus one, gives none. A
 * Pioneer element with no Foundry counterpart: Foundry's repertoire is spells the player adds by hand.
 */
export const RepertoireSpellsElement = z.strictObject({
  key: z.literal(RuleElementKey.RepertoireSpells),
  entry: EntrySourceSlug,
  spells: z.array(GrantedSpell).min(1).max(REPERTOIRE_SPELLS_MAX).readonly(),
  ...ruleElementBase,
});

export type RepertoireSpellsElement = z.infer<typeof RepertoireSpellsElement>;

/**
 * Adds spells of one rank to a spontaneous entry's repertoire, apart from its slots (ADR-0063): a bard's Magnum Opus,
 * a sorcerer's Bloodline Paragon and an oracle's Oracular Clarity each add two 10th-rank spells to a single 10th-rank
 * slot. Below 10th rank a repertoire holds as many spells as the entry has slots plus these; at 10th rank its slots
 * never size it, so it holds these alone. Those of every element in play for an entry add up per rank. One for an entry
 * not in play, or a prepared, innate or focus one, adds none. A Pioneer element with no Foundry counterpart, like
 * `SpellSlots`.
 */
export const RepertoireCountElement = z.strictObject({
  key: z.literal(RuleElementKey.RepertoireCount),
  entry: EntrySourceSlug,
  rank: SpellRank,
  value: SlotCount,
  ...ruleElementBase,
});

export type RepertoireCountElement = z.infer<typeof RepertoireCountElement>;

/**
 * Lets a spontaneous entry add up to `value` spells to its repertoire from the spells the deity a `ChoiceSet` stored
 * under `choice` grants (ADR-0063): an oracle's Divine Access adds up to three cleric spells a chosen deity grants. Each
 * is learned at its own rank, once the entry has slots of it, apart from the entry's slots. Those of every element in
 * play for an entry add up. One for an entry not in play, or a prepared, innate or focus one, or whose choice is
 * unanswered, adds none. A Pioneer element with no Foundry counterpart, like `SpellSlots`.
 */
export const RepertoireDeitySpellsElement = z.strictObject({
  key: z.literal(RuleElementKey.RepertoireDeitySpells),
  entry: EntrySourceSlug,
  choice: RuleSlug,
  value: SlotCount,
  ...ruleElementBase,
});

export type RepertoireDeitySpellsElement = z.infer<typeof RepertoireDeitySpellsElement>;

/** The most spells a `FocusSpells` element names: a feature grants one or two. */
const FOCUS_SPELLS_MAX = 8;

/**
 * Gives a focus entry focus spells (ADR-0050): a domain spell, a composition, a hex, an order or school spell, focus
 * cantrips included. They are cast heightened to half the character's level rounded up, with the entry's spell attack
 * and DC. Those of every element in play for an entry add up, each spell once; one for an entry not in play, or for
 * one that isn't a focus entry, gives none. The focus pool follows from them, one Focus Point per focus spell that
 * isn't a cantrip, at most 3, so the element names no points. A Pioneer element with no Foundry counterpart: Foundry's
 * focus spells are items the player adds to a focus entry by hand.
 */
export const FocusSpellsElement = z.strictObject({
  key: z.literal(RuleElementKey.FocusSpells),
  entry: EntrySourceSlug,
  spells: z.array(ContentId).min(1).max(FOCUS_SPELLS_MAX).readonly().check(uniqueItems),
  ...ruleElementBase,
});

export type FocusSpellsElement = z.infer<typeof FocusSpellsElement>;

/** The most Focus Points a focus pool holds, however many focus spells feed it (Player Core). */
export const FOCUS_POOL_MAX = 3;

/** A number of Focus Points: a focus pool's maximum, or the points in it. */
export const FocusPoints = Pg.smallint().min(0).max(FOCUS_POOL_MAX).brand<'FocusPoints'>();

export type FocusPoints = z.infer<typeof FocusPoints>;

/** The Focus Points a `FocusPool` element adds to the pool. */
export const FocusPoolPoints = Pg.smallint().min(1).max(FOCUS_POOL_MAX).brand<'FocusPoolPoints'>();

export type FocusPoolPoints = z.infer<typeof FocusPoolPoints>;

/**
 * Adds Focus Points to a focus entry's pool beyond the ones its focus spells give (ADR-0050 left room for it): an
 * animist's Third and Fourth Apparition each add one, with no spell of their own. The pool is one point per focus
 * spell that isn't a cantrip plus these, at most 3. Those of every element in play for an entry add up; one for an
 * entry not in play, or that isn't a focus entry, adds none. A Pioneer element with no Foundry counterpart: Foundry's
 * `ActiveEffectLike` on `system.resources.focus.max` is the actor's number, which nothing derives.
 */
export const FocusPoolElement = z.strictObject({
  key: z.literal(RuleElementKey.FocusPool),
  entry: EntrySourceSlug,
  value: FocusPoolPoints,
  ...ruleElementBase,
});

export type FocusPoolElement = z.infer<typeof FocusPoolElement>;

/** The most spells an `InnateSpells` element names: a feat, heritage or ancestry feature grants one or a few. */
const INNATE_SPELLS_MAX = 8;

/**
 * Gives an innate entry the spells a feat, heritage or ancestry feature lets the character cast innately (ADR-0067):
 * Fey Influence's once-a-day spell, Grown of Oak's, a dedication's. Each is named with the rank it is cast at, a cantrip
 * or 1 to 10, so a spell heightened by the feature carries its rank. Those of every element in play for an entry add
 * up, each rank and spell once; one for an entry not in play, or for one that isn't innate, gives none. Innate spells
 * take no slot and no repertoire place. A Pioneer element with no Foundry counterpart: Foundry's innate spells are
 * items the player adds to an innate entry by hand.
 */
export const InnateSpellsElement = z.strictObject({
  key: z.literal(RuleElementKey.InnateSpells),
  entry: EntrySourceSlug,
  spells: z.array(GrantedSpell).min(1).max(INNATE_SPELLS_MAX).readonly(),
  ...ruleElementBase,
});

export type InnateSpellsElement = z.infer<typeof InnateSpellsElement>;
