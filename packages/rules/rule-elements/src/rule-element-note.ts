import { ContentText, DegreeOfSuccessSchema, RichText, uniqueItems } from '@pioneer/rules/core';
import * as z from 'zod';

import { ModifierTargets, ruleElementBase, RuleElementKey } from './rule-element-base';

const OUTCOMES_MAX = 4;

/**
 * A note shown with the targeted rolls (an ammunition's effect on a hit, a feat's result on a critical success), as
 * Foundry pf2e's `Note` does. With `outcome` it shows only on those degrees of success. `title` heads the note, and
 * `text` is its wording.
 */
export const NoteElement = z.strictObject({
  key: z.literal(RuleElementKey.Note),
  selectors: ModifierTargets,
  title: ContentText.optional(),
  text: RichText,
  outcome: z.array(DegreeOfSuccessSchema).min(1).max(OUTCOMES_MAX).readonly().check(uniqueItems).optional(),
  ...ruleElementBase,
});

export type NoteElement = z.infer<typeof NoteElement>;
