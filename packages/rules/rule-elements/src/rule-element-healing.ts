import { DamageTypeSchema, uniqueItems } from '@pioneer/rules/core';
import * as z from 'zod';

import { ruleElementBase, RuleElementKey } from './rule-element-base';
import { ModifierValue } from './rule-element-numbers';

const DEACTIVATORS_MAX = 8;

/** What kind of recovery a `FastHealing` is. Regeneration also stops the creature's wounds from dying it. */
export const FastHealingType = { FastHealing: 'fast-healing', Regeneration: 'regeneration' } as const;

/**
 * Hit Points the character regains at the start of each turn, as Foundry pf2e's `FastHealing` does. `type` is fast
 * healing unless it says regeneration. Damage of a `deactivatedBy` type switches it off until the next turn.
 */
export const FastHealingElement = z.strictObject({
  key: z.literal(RuleElementKey.FastHealing),
  value: ModifierValue,
  type: z.enum(FastHealingType).optional(),
  deactivatedBy: z.array(DamageTypeSchema).min(1).max(DEACTIVATORS_MAX).readonly().check(uniqueItems).optional(),
  ...ruleElementBase,
});

export type FastHealingElement = z.infer<typeof FastHealingElement>;

/** Hit Points added to the first healing from a spell or effect; Pioneer's own element, with no Foundry counterpart. */
export const HealingBonusElement = z.strictObject({
  key: z.literal(RuleElementKey.HealingBonus),
  value: ModifierValue,
  ...ruleElementBase,
});

export type HealingBonusElement = z.infer<typeof HealingBonusElement>;

/** What a new save at the start of a turn is against. */
export const TurnStartSaveTarget = { HostileSpell: 'hostile-spell' } as const;

/** A new save the character may attempt at the start of each turn against a hostile spell; a success ends the spell. */
export const TurnStartSaveElement = z.strictObject({
  key: z.literal(RuleElementKey.TurnStartSave),
  against: z.enum(TurnStartSaveTarget),
  ...ruleElementBase,
});

export type TurnStartSaveElement = z.infer<typeof TurnStartSaveElement>;

/**
 * When a `TempHP` gives its Hit Points, as Foundry pf2e's `events` say: `onCreate` when its item is added to the
 * character (the default), and `onTurnStart` again at the start of each of the character's turns (not by default).
 */
const TempHpEvents = z.strictObject({
  onCreate: z.boolean().optional(),
  onTurnStart: z.boolean().optional(),
});

/**
 * Temporary Hit Points the element gives the character, as Foundry pf2e's `TempHP` does, at the times its `events`
 * name. Temporary Hit Points do not stack: each time raises them only to this.
 */
export const TempHPElement = z.strictObject({
  key: z.literal(RuleElementKey.TempHP),
  value: ModifierValue,
  events: TempHpEvents.optional(),
  ...ruleElementBase,
});

export type TempHPElement = z.infer<typeof TempHPElement>;

/**
 * Hit Points the character loses when the element's item is added, as Foundry pf2e's `LoseHitPoints` does: not damage,
 * so temporary Hit Points are left alone. Unless `recoverable` is false the loss can be healed. A loss that is not
 * recoverable also lowers what healing can restore while the item lasts, and nothing is given back when it ends.
 */
export const LoseHitPointsElement = z.strictObject({
  key: z.literal(RuleElementKey.LoseHitPoints),
  value: ModifierValue,
  recoverable: z.boolean().optional(),
  ...ruleElementBase,
});

export type LoseHitPointsElement = z.infer<typeof LoseHitPointsElement>;
