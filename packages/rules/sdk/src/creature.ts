import {
  ArmorClass,
  ATTRIBUTE_MODIFIER_MIN,
  ContentText,
  DamageAdjustment,
  EntrySlug,
  Feet,
  HitPoints,
  Immunity,
  Level,
  Modifier,
  RulesMessage,
  SizeSchema,
  Slug,
  Trait,
} from '@pioneer/rules/core';
import type { ValueOf } from '@pioneer/shared/kernel';
import { issueParams, message, Pg, Uuid } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { creatureStatBlockFields } from './creature-stat-block';

/** The highest attribute modifier a stat block prints: an ancient dragon's Strength is +12, past a character's +7. */
const CREATURE_ATTRIBUTE_MAX = 15;

/** A creature's attribute modifier, which runs higher than a character's but no lower. */
const CreatureAttributeModifier = Pg.smallint()
  .min(ATTRIBUTE_MODIFIER_MIN)
  .max(CREATURE_ATTRIBUTE_MAX)
  .brand<'CreatureAttributeModifier'>();

type CreatureAttributeModifier = z.infer<typeof CreatureAttributeModifier>;

/** The six attribute modifiers on a stat block. */
const CreatureAttributes = z.object({
  str: CreatureAttributeModifier,
  dex: CreatureAttributeModifier,
  con: CreatureAttributeModifier,
  int: CreatureAttributeModifier,
  wis: CreatureAttributeModifier,
  cha: CreatureAttributeModifier,
});

type CreatureAttributes = z.infer<typeof CreatureAttributes>;

/** The most class hints an NPC lists. */
const CLASS_HINTS_MAX = 8;

/** Id of a creature content entry (UUIDv5 of `<pack>/<slug>`). */
export const CreatureId = Uuid.brand<'CreatureId'>();

export type CreatureId = z.infer<typeof CreatureId>;

/**
 * What a creature is: a monster (a creature with a type and recall knowledge) or an NPC (an archetypal person with a
 * role). A field of one `creature` kind, so there is one browser and one stat block. `hazard` joins later.
 */
export const CreatureRole = { Monster: 'monster', Npc: 'npc' } as const;

export type CreatureRole = ValueOf<typeof CreatureRole>;

const CreatureRoleSchema = z.enum(CreatureRole);

/** The levels an NPC archetype is written for ("Guard, 1 to 3"). */
export const NpcLevelRange = z
  .strictObject({ min: Level, max: Level })
  .refine(({ min, max }) => min <= max, issueParams(message(RulesMessage.CreatureLevelRange)));

export type NpcLevelRange = z.infer<typeof NpcLevelRange>;

/** What only an NPC has: the tags and hints NPC Core prints beside the stat block. All optional. */
export const NpcDetails = z.strictObject({
  /** The ancestry or heritage the archetype is written as ("human", "dwarf"). */
  ancestry: Slug.optional(),
  occupation: ContentText.optional(),
  levelRange: NpcLevelRange.optional(),
  /** The classes the NPC fights like ("as a class" hints), by class slug. */
  classHints: z.array(Slug).max(CLASS_HINTS_MAX).readonly().optional(),
});

export type NpcDetails = z.infer<typeof NpcDetails>;

/** Whether the NPC-only details sit on an NPC. */
export function npcDetailsOnNpc({
  role,
  npc,
}: {
  readonly role: CreatureRole;
  readonly npc?: NpcDetails | undefined;
}): boolean {
  return npc === undefined || role === CreatureRole.Npc;
}

export const NPC_ONLY = { ...issueParams(message(RulesMessage.CreatureNpcOnly)), path: ['npc'] };

/** Schema every pack's creature (stat block) entries must satisfy, with its abilities' `rules` as references. */
export const CreatureDefinitionModel = z.object({
  slug: EntrySlug,
  name: ContentText,
  /** -1 is valid for the weakest creatures. */
  level: Level,
  role: CreatureRoleSchema,
  size: SizeSchema,
  traits: z.array(Trait).readonly(),
  perception: Modifier,
  attributes: CreatureAttributes,
  armorClass: ArmorClass,
  saves: z.object({ fortitude: Modifier, reflex: Modifier, will: Modifier }),
  hitPoints: HitPoints,
  immunities: z.array(Immunity).readonly(),
  weaknesses: z.array(DamageAdjustment).readonly(),
  resistances: z.array(DamageAdjustment).readonly(),
  speed: Feet,
  npc: NpcDetails.optional(),
  ...creatureStatBlockFields,
});

export type CreatureDefinitionModel = z.infer<typeof CreatureDefinitionModel>;

/** A creature's `data` on the `ContentEntry` envelope: the stat block less what the envelope carries. */
export const CreatureDataModel = z
  .strictObject(CreatureDefinitionModel.omit({ slug: true, name: true, level: true, traits: true }).shape)
  .refine(npcDetailsOnNpc, NPC_ONLY);

export type CreatureDataModel = z.infer<typeof CreatureDataModel>;

/** What a target ignores, takes extra from, and shrugs off: the IWR lines of its stat block, or a character's. */
export const DamageTarget = CreatureDefinitionModel.pick({ immunities: true, weaknesses: true, resistances: true });

export type DamageTarget = z.infer<typeof DamageTarget>;

/** A target with no immunities, weaknesses or resistances. */
export const NO_DEFENCES: DamageTarget = { immunities: [], weaknesses: [], resistances: [] };
