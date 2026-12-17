import {
  ActionData,
  ConditionData,
  ContentKind,
  DamageTypeData,
  SenseData,
  StatisticData,
  TraitData,
} from '@pioneer/rules/core';

import { AncestryData } from './ancestry';
import { ArchetypeData } from './archetype';
import { BackgroundData } from './background';
import { ClassData } from './character-class';
import { CompanionSpeciesData } from './companion-species';
import { CreatureDataModel } from './creature';
import { DeityData } from './deity';
import { EffectData } from './effect';
import { EnvironmentData } from './environment';
import { EQUIPMENT_KIND_DATA } from './equipment-kind-data';
import { AncestryFeatureData, ClassFeatureData, FeatData } from './feat';
import { HeritageData } from './heritage';
import { LanguageData } from './language';
import { MAGIC_KIND_DATA } from './magic-kind-data';
import { VariantRuleData } from './variant-rule';

/**
 * The `data` schema for each kind that has one, with a creature's `rules` as references (`KIND_DATA` in
 * `typed-content.ts` parses them). A kind joins here with its schema module and an arm of `Entry`
 * (`content-entry.ts`, or `equipment-entries.ts` for the equipment kinds); the rest of `ContentKind` is rejected
 * until it does. The magic kinds come in from `magic-kind-data.ts`, the equipment kinds from
 * `equipment-kind-data.ts`.
 */
export const KIND_DATA_MODEL = {
  [ContentKind.Action]: ActionData,
  [ContentKind.Ancestry]: AncestryData,
  [ContentKind.AncestryFeature]: AncestryFeatureData,
  [ContentKind.Archetype]: ArchetypeData,
  [ContentKind.Background]: BackgroundData,
  [ContentKind.Class]: ClassData,
  [ContentKind.ClassFeature]: ClassFeatureData,
  [ContentKind.CompanionSpecies]: CompanionSpeciesData,
  [ContentKind.Condition]: ConditionData,
  [ContentKind.Creature]: CreatureDataModel,
  [ContentKind.DamageType]: DamageTypeData,
  [ContentKind.Deity]: DeityData,
  [ContentKind.Effect]: EffectData,
  [ContentKind.Environment]: EnvironmentData,
  [ContentKind.Feat]: FeatData,
  [ContentKind.Heritage]: HeritageData,
  [ContentKind.Language]: LanguageData,
  [ContentKind.Sense]: SenseData,
  [ContentKind.Statistic]: StatisticData,
  [ContentKind.Trait]: TraitData,
  [ContentKind.VariantRule]: VariantRuleData,
  ...MAGIC_KIND_DATA,
  ...EQUIPMENT_KIND_DATA,
} as const;

export type RegisteredKind = keyof typeof KIND_DATA_MODEL;

/** Every kind with a `data` schema, in `ContentKind` order. */
export const REGISTERED_KINDS: ReadonlyArray<RegisteredKind> = Object.values(ContentKind).filter(
  (kind): kind is RegisteredKind => Object.hasOwn(KIND_DATA_MODEL, kind),
);
