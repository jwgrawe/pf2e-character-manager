import {
  ActionCostSchema,
  ActionCount,
  AmmunitionType,
  ContentId,
  DamageFormula,
  DamageTypeSchema,
  isVariableCost,
  physicalFields,
  removesConditions,
  RulesMessage,
  SpellRank,
  uniqueItems,
  Usage,
  Uses,
} from '@pioneer/rules/core';
import type { ValueOf } from '@pioneer/shared/kernel';
import { issueParams, message } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { DamageKind } from './spell';

/** What a consumable is, as Foundry pf2e sorts them; `ammunition` is Foundry's `ammo` item type. */
export const ConsumableCategory = {
  Ammunition: 'ammunition',
  Catalyst: 'catalyst',
  Drug: 'drug',
  Elixir: 'elixir',
  Fulu: 'fulu',
  Gadget: 'gadget',
  Mutagen: 'mutagen',
  Oil: 'oil',
  Other: 'other',
  Poison: 'poison',
  Potion: 'potion',
  Scroll: 'scroll',
  Snare: 'snare',
  Talisman: 'talisman',
  Toolkit: 'toolkit',
  Wand: 'wand',
} as const;

export type ConsumableCategory = ValueOf<typeof ConsumableCategory>;

/**
 * The damage or healing using it rolls ("1d8 vitality healing", a minor healing potion). With no `damageType` it is
 * untyped (an Elixir of Life's Hit Points).
 */
const ConsumableDamage = z.strictObject({
  formula: DamageFormula,
  damageType: DamageTypeSchema.optional(),
  kind: z.enum(DamageKind),
});

/** The spell a scroll or wand holds, at the rank it casts it. */
const ConsumableSpell = z.strictObject({ spell: ContentId, rank: SpellRank });

const AMMUNITION_TYPES_MAX = 8;

const UP_TO = { ...issueParams(message(RulesMessage.ActionUpTo)), path: ['upTo'] };

/** What using a consumable costs: the glyph on its Activate line, and with a cost that counts actions, the most it can take. */
export const ConsumableActivation = z
  .strictObject({
    cost: ActionCostSchema,
    upTo: ActionCount.optional(),
  })
  .refine(({ cost, upTo }) => upTo === undefined || isVariableCost(cost, upTo), UP_TO);

export type ConsumableActivation = z.infer<typeof ConsumableActivation>;

/**
 * A consumable's `data` on the `ContentEntry` envelope, ammunition included. `uses` is how many times it can be used
 * before it is spent, once when absent; a `kept` one stays when spent (a wand, cast once a day). Ammunition names the
 * kinds it can be fired as (`arrows`, `bolts`), a magazine its one kind, and ammunition that names none fits any
 * weapon that doesn't take a magazine.
 */
export const ConsumableData = z
  .strictObject({
    ...physicalFields,
    ...removesConditions,
    category: z.enum(ConsumableCategory),
    uses: Uses.optional(),
    kept: z.boolean().optional(),
    activation: ConsumableActivation.optional(),
    /** The effect using it puts on the character (an elixir's bonus for an hour), by content id. */
    effect: ContentId.optional(),
    damage: ConsumableDamage.optional(),
    spell: ConsumableSpell.optional(),
    ammunition: z.array(AmmunitionType).min(1).max(AMMUNITION_TYPES_MAX).readonly().check(uniqueItems).optional(),
    usage: Usage.optional(),
  })
  .refine(({ category, ammunition }) => ammunition === undefined || category === ConsumableCategory.Ammunition, {
    ...issueParams(message(RulesMessage.ConsumableAmmunition)),
    path: ['ammunition'],
  });

export type ConsumableData = z.infer<typeof ConsumableData>;
