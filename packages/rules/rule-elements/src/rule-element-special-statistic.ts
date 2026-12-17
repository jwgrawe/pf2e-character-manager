import { MagicTraditionSchema, Predicate } from '@pioneer/rules/core';
import * as z from 'zod';

import { ruleElementBase, RuleElementKey, RuleSlug } from './rule-element-base';

/**
 * What a special statistic is: a check the character rolls against a DC (`attack-roll`, `check`). Foundry's
 * `simple` type does nothing and is left to the backlog.
 */
export const SpecialStatisticType = { AttackRoll: 'attack-roll', Check: 'check' } as const;

export const SpecialStatisticTypeSchema = z.enum(SpecialStatisticType);

export type SpecialStatisticType = z.infer<typeof SpecialStatisticTypeSchema>;

/**
 * The statistics a special statistic is derived from: the class DC, as Pioneer has one for the character's class, and
 * the character's spell attack and DC (`class-spell`), the best of its spellcasting entries'.
 */
export const SpecialStatisticBase = { ClassDc: 'class-dc', ClassSpell: 'class-spell' } as const;

export const SpecialStatisticBaseSchema = z.enum(SpecialStatisticBase);

export type SpecialStatisticBase = z.infer<typeof SpecialStatisticBaseSchema>;

/**
 * The spells a special statistic casts items with: those of `tradition` when it is given, and those the item and the
 * spell satisfy `predicate` (`item:category:scroll`, `spell:trait:air`) when it is given. With neither, every item spell.
 */
export const SpecialStatisticItemCasting = z.strictObject({
  tradition: MagicTraditionSchema.optional(),
  predicate: Predicate.optional(),
});

export type SpecialStatisticItemCasting = z.infer<typeof SpecialStatisticItemCasting>;

/**
 * A statistic the item gives the character, as Foundry pf2e's `SpecialStatistic` does: it takes its value from the
 * statistic it `extends` (a kineticist's impulse attack is its class DC less 10; its DC is the class DC), under its own
 * selectors so modifiers and notes can reach it: `<slug>-attack-roll` or `<slug>-check` for the check, and
 * `<slug>-dc` for the DC. `display.label` names it. `itemCasting` marks the item spells the character casts through it,
 * and the sheet shows them with its attack and DC. Statistics that extend no other one (a creature's) are not carried.
 */
export const SpecialStatisticElement = z.strictObject({
  key: z.literal(RuleElementKey.SpecialStatistic),
  slug: RuleSlug,
  type: SpecialStatisticTypeSchema.optional(),
  extends: SpecialStatisticBaseSchema,
  itemCasting: SpecialStatisticItemCasting.optional(),
  ...ruleElementBase,
});

export type SpecialStatisticElement = z.infer<typeof SpecialStatisticElement>;
