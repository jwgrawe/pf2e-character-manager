import {
  AttributeBoost,
  Attributes,
  ContentId,
  ContentText,
  EntrySlug,
  Feet,
  HitPoints,
  LanguageCount,
  SizeSchema,
  Trait,
  uniqueItems,
} from '@pioneer/rules/core';
import { Uuid } from '@pioneer/shared/kernel';
import * as z from 'zod';

/** Id of an ancestry content entry (UUIDv5 of `<pack>/<slug>`). */
export const AncestryId = Uuid.brand<'AncestryId'>();

export type AncestryId = z.infer<typeof AncestryId>;

const BOOSTS_MAX = 4;

const LANGUAGES_MAX = 64;

/** `language` entries by id, each once. */
export const LanguageList = z.array(ContentId).max(LANGUAGES_MAX).readonly().check(uniqueItems);

/** The languages an ancestry offers on top of those it grants (Foundry pf2e's `additionalLanguages`). */
const AdditionalLanguages = z.strictObject({
  /** How many languages a character picks beyond those granted; the Intelligence modifier adds to it. */
  count: LanguageCount,
  /** `language` entries to pick from. */
  options: LanguageList,
});

/** Schema every pack's ancestry entries must satisfy. Its boosts and flaws start the character's attribute modifiers. */
export const AncestryDefinition = z.object({
  slug: EntrySlug,
  name: ContentText,
  hitPoints: HitPoints,
  size: SizeSchema,
  speed: Feet,
  traits: z.array(Trait).readonly(),
  boosts: z.array(AttributeBoost).max(BOOSTS_MAX).readonly(),
  flaws: Attributes,
  /** `language` entries every member speaks; absent for an ancestry a test pack defines without them. */
  languages: LanguageList.optional(),
  additionalLanguages: AdditionalLanguages.optional(),
  /** The `sense` entry for its vision (darkvision, low-light vision); absent for ordinary vision. */
  vision: ContentId.optional(),
});

export type AncestryDefinition = z.infer<typeof AncestryDefinition>;

/**
 * An ancestry's `data` on the `ContentEntry` envelope: the definition less what the envelope carries, and the rest
 * of what Foundry pf2e stores for it. Its features (Darkvision as an ancestry feature, a heritage choice) are in
 * `rules`.
 */
export const AncestryData = z.strictObject({
  ...AncestryDefinition.omit({ slug: true, name: true, traits: true }).shape,
  /** `language` entries every member speaks. */
  languages: LanguageList,
  additionalLanguages: AdditionalLanguages,
  reach: Feet,
});

export type AncestryData = z.infer<typeof AncestryData>;
