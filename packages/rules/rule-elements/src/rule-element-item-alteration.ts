import { DamageTypeSchema, Predicate, RichText, RulesMessage, Slug, Trait } from '@pioneer/rules/core';
import { issueParams, message } from '@pioneer/shared/kernel';
import type { ValueOf } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { ruleElementBase, RuleElementKey, RuleValue } from './rule-element-base';

/** How an item alteration changes a number. */
export const NumericAlterationMode = {
  Add: 'add',
  Subtract: 'subtract',
  Multiply: 'multiply',
  Upgrade: 'upgrade',
  Downgrade: 'downgrade',
  Override: 'override',
} as const;

export type NumericAlterationMode = ValueOf<typeof NumericAlterationMode>;

/** Item numbers an alteration can change. More land with the Epic 2.6 translators. */
export const NumericItemProperty = {
  AcBonus: 'ac-bonus',
  CheckPenalty: 'check-penalty',
  DexCap: 'dex-cap',
  Hardness: 'hardness',
  HitPointsMax: 'hp-max',
  RangeIncrement: 'range-increment',
  Reach: 'reach',
  SpeedPenalty: 'speed-penalty',
  Strength: 'strength',
  DamageDice: 'damage-dice',
  /**
   * The faces of a weapon's damage die (6 for a d6): Powerful Fist's `upgrade` to 6 makes a 1d4 fist 1d6. A result that
   * is no die size (4, 6, 8, 10 or 12) leaves the die as it was. Foundry's `upgrade` with no value steps the die one
   * size; here the value names the size.
   */
  DamageDiceFaces: 'damage-dice-faces',
  /** The item's potency grade: a weapon's item bonus to attack, or what an armour adds to its AC bonus. */
  Potency: 'potency',
  /** The grade of striking rune a weapon has: the damage dice it adds to the weapon's own. */
  Striking: 'striking',
  /** The grade of resilient rune an armour has: its item bonus to saving throws. */
  Resilient: 'resilient',
  /**
   * The size of a spell's area, in feet: a burst's radius, a cone's or line's length (a wand of widening). Translated
   * and carried; no item yet supplies it, so it changes nothing until the engine support of #817 reads a spell's area.
   */
  AreaSize: 'area-size',
} as const;

export type NumericItemProperty = ValueOf<typeof NumericItemProperty>;

export const TraitAlterationMode = { Add: 'add', Remove: 'remove' } as const;

export type TraitAlterationMode = ValueOf<typeof TraitAlterationMode>;

/** How an alteration changes an item's text: it adds to what the item says, or says something else. */
export const DescriptionAlterationMode = { Add: 'add', Override: 'override' } as const;

export type DescriptionAlterationMode = ValueOf<typeof DescriptionAlterationMode>;

/**
 * A tag of an item (`other-tags`): a slug, or slugs joined by `:` where a rule names a tag after what it belongs to
 * (`ancestral-spell:fleshwarp`). A predicate reads it as `item:tag:<tag>`.
 */
export const ItemTag = z
  .string()
  .refine((tag) => tag.split(':').every((segment) => Slug.safeParse(segment).success))
  .brand<'ItemTag'>();

export type ItemTag = z.infer<typeof ItemTag>;

/** Item properties that are not numbers. */
export const ItemProperty = {
  Traits: 'traits',
  DamageType: 'damage-type',
  Materials: 'materials',
  PropertyRunes: 'property-runes',
  OtherTags: 'other-tags',
  Description: 'description',
} as const;

export type ItemProperty = ValueOf<typeof ItemProperty>;

const OverrideMode = z.literal(NumericAlterationMode.Override);

/** The faces of the die sizes (d4 to d12): what a `damage-dice-faces` value names. */
const DIE_SIZE_FACES: ReadonlySet<number> = new Set([4, 6, 8, 10, 12]);

/** The modes whose value names the result, so a `damage-dice-faces` value in them must be a die size. */
const NAMED_DIE_MODES: ReadonlySet<NumericAlterationMode> = new Set([
  NumericAlterationMode.Upgrade,
  NumericAlterationMode.Downgrade,
  NumericAlterationMode.Override,
]);

/** Fields of every alteration: which items it reaches (their roll options, `item:trait:shield`). */
const alterationBase = {
  key: z.literal(RuleElementKey.ItemAlteration),
  items: Predicate,
  /** Reaches only the inventory item the rune is etched onto, as `AdjustStrike`'s `etched` does. */
  etched: z.literal(true).optional(),
};

/**
 * Changes a property of the character's items that satisfy `items`: a shield's hardness, a
 * weapon's traits, damage type, range increment, materials, property runes or tags (`other-tags`). The `property` decides which modes and values fit.
 */
export const ItemAlterationElement = z.discriminatedUnion('property', [
  z
    .strictObject({
      ...alterationBase,
      property: z.enum(NumericItemProperty),
      mode: z.enum(NumericAlterationMode),
      value: RuleValue,
      ...ruleElementBase,
    })
    .check((context) => {
      const { property, mode, value } = context.value;

      // A die the value names must be a die size; one worked out (`add`, a formula) is checked where it is applied.
      if (
        property === NumericItemProperty.DamageDiceFaces &&
        NAMED_DIE_MODES.has(mode) &&
        typeof value === 'number' &&
        !DIE_SIZE_FACES.has(value)
      ) {
        context.issues.push({
          code: 'custom',
          input: value,
          path: ['value'],
          ...issueParams(message(RulesMessage.ItemAlterationDieSize, { value })),
        });
      }
    }),
  z.strictObject({
    ...alterationBase,
    property: z.literal(ItemProperty.Traits),
    mode: z.enum(TraitAlterationMode),
    value: Trait,
    ...ruleElementBase,
  }),
  z.strictObject({
    ...alterationBase,
    property: z.enum([ItemProperty.Materials, ItemProperty.PropertyRunes]),
    mode: z.enum(TraitAlterationMode),
    value: Slug,
    ...ruleElementBase,
  }),
  z.strictObject({
    ...alterationBase,
    property: z.literal(ItemProperty.OtherTags),
    mode: z.enum(TraitAlterationMode),
    value: ItemTag,
    ...ruleElementBase,
  }),
  z.strictObject({
    ...alterationBase,
    property: z.literal(ItemProperty.Description),
    mode: z.enum(DescriptionAlterationMode),
    value: RichText,
    ...ruleElementBase,
  }),
  z.strictObject({
    ...alterationBase,
    property: z.literal(ItemProperty.DamageType),
    mode: OverrideMode,
    value: DamageTypeSchema,
    ...ruleElementBase,
  }),
]);

export type ItemAlterationElement = z.infer<typeof ItemAlterationElement>;
