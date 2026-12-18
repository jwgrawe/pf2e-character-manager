import { ChoiceValue, RuleSlug, SlotRank } from '@pioneer/rules/rule-elements';
import { ContentId, ContentKindSchema, ContentText, Level, SlotKey, Slug, SpellRank, Take } from '@pioneer/rules/sdk';
import { MessageDescriptorSchema } from '@pioneer/shared/kernel';
import type { ValueOf } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { BoostSource } from './attribute-boosts';
import { SkillSlotKind } from './skill-training';

/**
 * Where a slot stands for the character at its level (character-model.md, "Choice slots"). Worked out on every read
 * from the picks and the content, never stored.
 */
export const SlotStatus = {
  /** On the character, with nothing picked. */
  Open: 'open',
  /** On the character, with a pick it offers. */
  Filled: 'filled',
  /** Opens above the character's level: the plan. */
  Planned: 'planned',
  /** A pick kept for a slot the character no longer has, at its level or above; it comes back with the slot. */
  Hidden: 'hidden',
  /** A pick the slot doesn't offer, or whose content isn't loaded. */
  Invalid: 'invalid',
} as const;

export type SlotStatus = ValueOf<typeof SlotStatus>;

/**
 * What kind of slot it is: one the character has itself, an attribute boost or flaw, a trained skill or skill increase,
 * a `ChoiceSet` on an entry, a prepared or repertoire spell slot, or a signature spell slot.
 */
export const SlotSubjectKind = {
  Root: 'root',
  Boost: 'boost',
  Flaw: 'flaw',
  /** The choice of alternate ancestry boosts (Player Core): two free boosts and no flaws in place of the ancestry's own. */
  AlternateBoosts: 'alternate-boosts',
  Skill: 'skill',
  Language: 'language',
  Choice: 'choice',
  Spell: 'spell',
  Signature: 'signature',
  /** A spell the witch's familiar knows (ADR-0044). */
  FamiliarSpell: 'familiar-spell',
  /** One of the day's familiar or master abilities (Player Core, Familiar Abilities). */
  FamiliarAbility: 'familiar-ability',
} as const;

export type SlotSubjectKind = ValueOf<typeof SlotSubjectKind>;

/** A prepared slot's rank: cantrips, or 1 to 10. */
const PreparedRankSchema = z.union([z.literal(SlotRank.Cantrip), SpellRank]);

/** What a slot is for, so the sheet can name it. */
export const SlotSubject = z.discriminatedUnion('kind', [
  /** The ancestry, background or class slot: its key names it. */
  z.strictObject({ kind: z.literal(SlotSubjectKind.Root), content: ContentKindSchema }),
  z.strictObject({ kind: z.literal(SlotSubjectKind.Boost), source: z.enum(BoostSource), level: Level }),
  /** A voluntary ancestry flaw: its key numbers it. */
  z.strictObject({ kind: z.literal(SlotSubjectKind.Flaw) }),
  /** Alternate ancestry boosts taken: its key is `ALTERNATE_BOOSTS_SLOT`. */
  z.strictObject({ kind: z.literal(SlotSubjectKind.AlternateBoosts) }),
  /** A trained skill or a skill increase, at the level it comes at. */
  z.strictObject({ kind: z.literal(SlotSubjectKind.Skill), source: z.enum(SkillSlotKind), level: Level }),
  /** A language slot, at the level it comes at; `entry` is the feature whose `Language` element opened it. */
  z.strictObject({
    kind: z.literal(SlotSubjectKind.Language),
    level: Level,
    entry: ContentId.optional(),
    entryName: ContentText.optional(),
  }),
  /** A `ChoiceSet` on `entry`, asking `prompt`; on a later take of a repeatable feat, `take` says which. */
  z.strictObject({
    kind: z.literal(SlotSubjectKind.Choice),
    entry: ContentId,
    take: Take.optional(),
    entryName: ContentText.optional(),
    prompt: ContentText.optional(),
  }),
  /**
   * A prepared slot of `rank` on the spellcasting entry `entry`: cantrips, or 1 to 10 (#478); with `pool`, one of the
   * entry's pool of that slug (#581).
   * A repertoire slot an element fills is `granted`.
   */
  z.strictObject({
    kind: z.literal(SlotSubjectKind.Spell),
    entry: Slug,
    pool: RuleSlug.optional(),
    rank: PreparedRankSchema,
    /** Filled by a `RepertoireSpells` element (ADR-0062): a bloodline's gift, which the character can't change. */
    granted: z.literal(true).optional(),
  }),
  /** The signature spell of `rank` on the spontaneous entry `entry` (#479). */
  z.strictObject({ kind: z.literal(SlotSubjectKind.Signature), entry: Slug, rank: SpellRank }),
  /** A spell the familiar of the witch entry `entry` knows: a cantrip, or a spell of `rank` at most. */
  z.strictObject({ kind: z.literal(SlotSubjectKind.FamiliarSpell), entry: Slug, rank: PreparedRankSchema }),
  /** One of the day's familiar or master abilities. */
  z.strictObject({ kind: z.literal(SlotSubjectKind.FamiliarAbility) }),
]);

export type SlotSubject = z.output<typeof SlotSubject>;

/**
 * One slot as the sheet shows it. `selectionName` names an entry or listed option picked; an attribute boost's or
 * flaw's pick is its attribute. `level` is where a planned slot opens, or where a planned pick that stopped being valid
 * is flagged.
 */
export const CharacterSlot = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal(SlotStatus.Open), key: SlotKey, subject: SlotSubject }),
  z.strictObject({
    status: z.literal(SlotStatus.Filled),
    key: SlotKey,
    subject: SlotSubject,
    selection: ChoiceValue,
    selectionName: ContentText.optional(),
  }),
  z.strictObject({
    status: z.literal(SlotStatus.Planned),
    key: SlotKey,
    subject: SlotSubject,
    level: Level,
    selection: ChoiceValue.optional(),
    selectionName: ContentText.optional(),
  }),
  z.strictObject({
    status: z.literal(SlotStatus.Invalid),
    key: SlotKey,
    subject: SlotSubject,
    level: Level.optional(),
    selection: ChoiceValue,
    reason: MessageDescriptorSchema,
  }),
  z.strictObject({
    status: z.literal(SlotStatus.Hidden),
    key: SlotKey,
    selection: ChoiceValue,
    selectionName: ContentText.optional(),
  }),
]);

export type CharacterSlot = z.output<typeof CharacterSlot>;

/** Why a stored pick is invalid; one message key per reason. */
export const SlotInvalidMessage = {
  NotOffered: 'rules.choices.invalid.notOffered',
  ContentNotLoaded: 'rules.choices.invalid.contentNotLoaded',
  BoostTaken: 'rules.choices.invalid.boostTaken',
  FlawTaken: 'rules.choices.invalid.flawTaken',
  SkillTrained: 'rules.choices.invalid.skillTrained',
  SkillRankCapped: 'rules.choices.invalid.skillRankCapped',
  LanguageKnown: 'rules.choices.invalid.languageKnown',
  SpellNoAccess: 'rules.choices.invalid.spellNoAccess',
  SpellUnfit: 'rules.choices.invalid.spellUnfit',
  SpellNotInPool: 'rules.choices.invalid.spellNotInPool',
  SpellNotInSpellbook: 'rules.choices.invalid.spellNotInSpellbook',
  SpellNotInRepertoire: 'rules.choices.invalid.spellNotInRepertoire',
  /** A cantrip an earlier cantrip slot of the same prepared entry holds already. */
  CantripAlreadyPrepared: 'rules.choices.invalid.cantripAlreadyPrepared',
  PrerequisitesNotMet: 'rules.choices.invalid.prerequisitesNotMet',
  DedicationLocked: 'rules.choices.invalid.dedicationLocked',
  /** An imported feat no slot offers, kept on the character. */
  NoSlot: 'rules.choices.invalid.noSlot',
  /** An imported heritage the ancestry does not offer, kept on the character. */
  NoHeritageSlot: 'rules.choices.invalid.noHeritageSlot',
  /** An imported language no language slot has room for, kept on the character. */
  NoLanguageSlot: 'rules.choices.invalid.noLanguageSlot',
  /** An imported spell no prepared or repertoire slot took, kept on the character. */
  NoSpellSlot: 'rules.choices.invalid.noSpellSlot',
} as const;
