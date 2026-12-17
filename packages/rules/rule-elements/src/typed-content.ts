import { ContentKind } from '@pioneer/rules/core';
import {
  creatureAbilityFields,
  CreatureDefinitionModel,
  KIND_DATA_MODEL,
  LIST_MAX,
  NPC_ONLY,
  npcDetailsOnNpc,
  REACTION_TRIGGER,
  reactionHasTrigger,
  VariantRuleDefinitionModel,
} from '@pioneer/rules/sdk';
import * as z from 'zod';

import { RuleElements } from './rule-element';

/** Schemas that parse a content entry's `rules` into full rule elements; the content model keeps them as references. */

/** A content entry's `rules`: every element parsed, in order. */
export const EntryRules = RuleElements.readonly();

/** A special ability on a stat block, with its rule elements parsed. */
export const CreatureAbility = z
  .strictObject({ ...creatureAbilityFields, rules: EntryRules })
  .refine(reactionHasTrigger, REACTION_TRIGGER);

export type CreatureAbility = z.infer<typeof CreatureAbility>;

const CreatureAbilities = z.array(CreatureAbility).max(LIST_MAX).readonly().optional();

/** Schema every pack's creature (stat block) entries must satisfy, with its abilities' rule elements parsed. */
export const CreatureDefinition = CreatureDefinitionModel.extend({ abilities: CreatureAbilities });

export type CreatureDefinition = z.infer<typeof CreatureDefinition>;

/** A creature's `data` on the `ContentEntry` envelope: the stat block less what the envelope carries. */
export const CreatureData = z
  .strictObject(CreatureDefinition.omit({ slug: true, name: true, level: true, traits: true }).shape)
  .refine(npcDetailsOnNpc, NPC_ONLY);

export type CreatureData = z.infer<typeof CreatureData>;

/** A variant rule as a pack defines it, with its rule elements parsed. */
export const VariantRuleDefinition = VariantRuleDefinitionModel.extend({ rules: RuleElements });

export type VariantRuleDefinition = z.infer<typeof VariantRuleDefinition>;

/** The `data` schema for each kind that has one: `KIND_DATA_MODEL` with a creature's rule elements parsed. */
export const KIND_DATA = { ...KIND_DATA_MODEL, [ContentKind.Creature]: CreatureData } as const;
