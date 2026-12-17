import { ContentId, Feet, SenseAcuitySchema } from '@pioneer/rules/core';
import * as z from 'zod';

import { ruleElementBase, RuleElementKey } from './rule-element-base';

/**
 * Gives the character a sense: a `sense` entry of the `core-rules` vocabulary (darkvision, scent, tremorsense), with
 * Foundry's `acuity` and `range`. Without an acuity the sense is precise, and without a range it reaches as far as the
 * character can perceive, as in Foundry. Both are read as written: leave them off a sense whose definition fixes them
 * (`SenseData`), as the importer does. Of several grants of one sense, one another beats on acuity or range is dropped
 * (rules-engine.md, "Senses").
 */
export const SenseElement = z.strictObject({
  key: z.literal(RuleElementKey.Sense),
  sense: ContentId,
  acuity: SenseAcuitySchema.optional(),
  /** How far the sense reaches; above 0. */
  range: Feet.positive().optional(),
  ...ruleElementBase,
});

export type SenseElement = z.infer<typeof SenseElement>;
