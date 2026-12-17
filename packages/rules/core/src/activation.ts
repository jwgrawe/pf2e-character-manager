import { issueParams, message } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { ActionCount, Frequency, isVariableCost } from './action';
import { ContentId, Slug } from './content-id';
import { RulesMessage } from './messages';
import { ActionCostSchema } from './rich-text';

const ACTIVATION_NAME_MAX = 100;
const ACTIVATIONS_MAX = 8;

const UP_TO = { ...issueParams(message(RulesMessage.ActionUpTo)), path: ['upTo'] };

/** The name of an item activation as the item gives it ("Take to the Skies"). */
export const ActivationName = z.string().trim().min(1).max(ACTIVATION_NAME_MAX).brand<'ActivationName'>();

export type ActivationName = z.infer<typeof ActivationName>;

/**
 * One way to activate an item, limited by a `frequency` when the item's text gives one. Its `slug` is the name within the item, so the uses
 * spent on it stay with it when the content is imported again. An `overcharge` activation can be used once more per
 * period beyond its frequency, at the cost the item's rules give; play counts that use apart from the others.
 *
 * Using it applies its `effect`, an effect entry that ends when the effect does. `unapplied` records an activation
 * whose effect the engine does not apply: the sheet marks it "not applied" so the player applies it by hand.
 */
export const Activation = z
  .strictObject({
    slug: Slug,
    name: ActivationName,
    /** How often it can be used; absent when the item's text gives none (Set Free), which counts no uses. */
    frequency: Frequency.optional(),
    overcharge: z.literal(true).optional(),
    /** The glyph it costs to activate; absent when the content does not say, which takes nothing from the turn. */
    cost: ActionCostSchema.optional(),
    /** With a `cost` that counts actions, the most it can take: a variable cost the user picks. */
    upTo: ActionCount.optional(),
    /** The effect using it puts on the character; absent when it puts none. */
    effect: ContentId.optional(),
    unapplied: z.literal(true).optional(),
  })
  .refine(({ cost, upTo }) => upTo === undefined || isVariableCost(cost, upTo), UP_TO);

export type Activation = z.infer<typeof Activation>;

/** An item's activations, each named once. */
export const Activations = z
  .array(Activation)
  .min(1)
  .max(ACTIVATIONS_MAX)
  .readonly()
  .check((context) => {
    const seen = new Set<Slug>();

    for (const [index, { slug }] of context.value.entries()) {
      if (seen.has(slug)) {
        context.issues.push({
          code: 'custom',
          input: context.value,
          path: [index, 'slug'],
          ...issueParams(message(RulesMessage.ListDuplicate, { value: slug })),
        });
      }

      seen.add(slug);
    }
  });

export type Activations = z.infer<typeof Activations>;
