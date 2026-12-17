import { ContentId, ContentText, EntrySlug, RuleReferences, SourceRef } from '@pioneer/rules/core';
import { Uuid } from '@pioneer/shared/kernel';
import type { ValueOf } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { VariantRuleLimits } from './variant-rule-limits';

/**
 * A structural change a variant rule needs that rule elements cannot make. It is declared as data so the builder
 * knows to offer it; the story that builds the change reads it. No behaviour hangs off it yet.
 */
export const VariantStructure = {
  /** Feat slots a class does not have (Free Archetype's archetype feats). */
  ExtraSlots: 'extraSlots',
  /** A second class beside the first (Dual Class). */
  SecondClass: 'secondClass',
  /** Free attribute boosts one level at a time instead of four at once (Gradual Attribute Boosts). */
  GradualBoosts: 'gradualBoosts',
  /** An apex attribute increase at 17th level: one more boost, which raises an attribute by 1 or to +4 (Automatic Bonus Progression). */
  ApexBoost: 'apexBoost',
  /** Picks of its own `ChoiceSet`s, which the builder offers as slots (Automatic Bonus Progression's skills). */
  ChoiceSlots: 'choiceSlots',
} as const;

export type VariantStructure = ValueOf<typeof VariantStructure>;

const VariantStructureSchema = z.enum(VariantStructure);

const StructureList = z.array(VariantStructureSchema).readonly();

/**
 * A variant rule's `data` on the `ContentEntry` envelope: the structural changes it needs beyond its `rules`, absent
 * for a variant that is a pure rule-element set (Proficiency Without Level).
 */
export const VariantRuleData = z.strictObject({
  structure: StructureList.optional(),
  limits: VariantRuleLimits.optional(),
});

export type VariantRuleData = z.infer<typeof VariantRuleData>;

/** Id of a variant rule content entry (UUIDv5 of `<pack>/<slug>`). */
export const VariantRuleId = Uuid.brand<'VariantRuleId'>();

export type VariantRuleId = z.infer<typeof VariantRuleId>;

const SOURCES_MAX = 16;

/** How many entries a variant rule may replace, as an entry's `supersedes` allows. */
const SUPERSEDES_MAX = 10;

/**
 * A variant rule as a pack defines it (GM Core's Proficiency Without Level): what it changes is in `rules`, put in
 * play for every character it is enabled for, each element's origin naming the variant. `sources` are where it is
 * written, since every breakdown line it explains cites them. Here `rules` are references; `VariantRuleDefinition`
 * (`typed-content.ts`) parses the elements.
 */
export const VariantRuleDefinitionModel = z.strictObject({
  slug: EntrySlug,
  name: ContentText,
  sources: z.array(SourceRef).min(1).max(SOURCES_MAX),
  rules: RuleReferences,
  /** The structural changes it needs beyond `rules`; absent when it needs none. */
  structure: StructureList.optional(),
  /** The table limits it changes while it is in force (ADR-0064); absent when it changes none. */
  limits: VariantRuleLimits.optional(),
  /** Entries it replaces for whoever has its pack in force; absent when it replaces none. */
  supersedes: z.array(ContentId).max(SUPERSEDES_MAX).readonly().optional(),
});

export type VariantRuleDefinitionModel = z.infer<typeof VariantRuleDefinitionModel>;
