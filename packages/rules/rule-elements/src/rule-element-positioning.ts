import { Feet } from '@pioneer/rules/core';
import * as z from 'zod';

import { ruleElementBase, RuleElementKey } from './rule-element-base';
import { CriticalDuration } from './rule-element-critical-effect';

/**
 * The element's owner counts as being in its own space or in an empty space of the player's choice within `feet` when
 * flanking is determined, a different one for each attack (a Dromaeosaur's support benefit).
 */
export const FlankingOverrideElement = z.strictObject({
  key: z.literal(RuleElementKey.FlankingOverride),
  feet: Feet,
  ...ruleElementBase,
});

export type FlankingOverrideElement = z.infer<typeof FlankingOverrideElement>;

/**
 * Creatures the owner threatens can't use reactions triggered by the character's actions, unless `unlessLevelHigher`
 * and their level is higher than the character's (a Snake's support benefit).
 */
export const ReactionBlockElement = z.strictObject({
  key: z.literal(RuleElementKey.ReactionBlock),
  unlessLevelHigher: z.boolean(),
  ...ruleElementBase,
});

export type ReactionBlockElement = z.infer<typeof ReactionBlockElement>;

/**
 * The owner can latch onto a creature the character's Strike damaged and move along with it for `duration`, and must
 * let go to Strike. A target smaller than the owner takes a `speedPenalty` to its Speeds and can't Fly while latched
 * (a Crocodile's support benefit).
 */
export const LatchElement = z.strictObject({
  key: z.literal(RuleElementKey.Latch),
  speedPenalty: Feet,
  duration: CriticalDuration,
  ...ruleElementBase,
});

export type LatchElement = z.infer<typeof LatchElement>;
