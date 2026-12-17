export {
  ContentPack,
  type ContentPackLoader,
  ContentPackManifest,
  ContentPackSchema,
  PackAncestry,
  PackCreature,
  PackStatistic,
  PackVisibility,
} from './content-pack';

export {
  CONTENT_FILTER_PROPERTIES,
  ContentFacetQuery,
  ContentListContract,
  ContentListPage,
  ContentListQuery,
  ContentSort,
} from './content-list';

export { ContentEntry } from './typed-content-entry';

export type { ContentEntryJson } from './typed-content-entry';

export { CreatureAbility, CreatureData, CreatureDefinition, KIND_DATA, VariantRuleDefinition } from './typed-content';

export {
  BundleBody,
  ByteCount,
  BundleEtag,
  BundleFile,
  BundleHash,
  BundlePath,
  bundleEtag,
  bundleLocale,
  bundlePath,
  ContentContract,
  ContentManifest,
  HomebrewContentContract,
  HomebrewManifestRequest,
  ManifestQuery,
} from './content-bundle';

export {
  CanonicalJson,
  canonicalJson,
  contentPackFromBundles,
  contentPackFromKindEntries,
  descriptionFromBundle,
  descriptionShard,
  entriesFromBundles,
} from './content-bundle';

export type {
  DescriptionBundle,
  DescriptionShard,
  FetchedKind,
  KindBundles,
  LocalisedDescription,
  PackBundles,
} from './content-bundle';

export {
  ContentEntryFile,
  ContentPackFile,
  contentPackFromContents,
  contentPackFromFiles,
  packContentsFromFiles,
} from './content-pack-file';

export type { PackContents, PackContentsLoader } from './content-pack-file';

export {
  type AncestryEntry,
  ContentRegistry,
  type ContentSource,
  type CreatureEntry,
  type StatisticEntry,
  type VariantRuleEntry,
  variantLimitsInForce,
} from './content-registry';

export {
  resolveSupersession,
  supersessionOf,
  type Supersession,
  type SupersessionConflict,
  type SupersedingEntry,
} from './supersession';

export { RuleElement, RuleElements } from './rule-element';

export {
  ModifierTarget,
  ModifierTargets,
  RuleDisplay,
  RuleElementKey,
  RuleNumber,
  RulePriority,
  RuleSlug,
  RuleValue,
} from './rule-element-base';

export {
  AdjustMode,
  AdjustModifierElement,
  ChangeElement,
  ChangeMode,
  DexterityCapElement,
  FlatModifierElement,
  ModifierValue,
  MultipleAttackPenaltyElement,
} from './rule-element-numbers';

export {
  CHOICES_MAX,
  ChoiceOption,
  ChoiceQuery,
  OwnedQuery,
  OWN_TRAIT_SOURCES,
  OwnTrait,
  ChoiceRef,
  isChoiceRef,
  ChoiceSetElement,
  ChoiceValue,
  GrantItemElement,
  RollOptionElement,
  RollOptionSuboption,
} from './rule-element-structure';

export {
  ItemAlterationElement,
  DescriptionAlterationMode,
  ItemProperty,
  ItemTag,
  NumericAlterationMode,
  NumericItemProperty,
  TraitAlterationMode,
} from './rule-element-item-alteration';

export { raisesPotency } from './rule-element-potency';

export { DefenceValue, ImmunityElement, ResistanceElement, WeaknessElement } from './rule-element-defences';

export { SenseElement } from './rule-element-sense';

export { LiftRestrictionElement } from './rule-element-lift-restriction';

export { GrantedShield, GrantShieldElement, HardnessBonus, ShardDamage } from './rule-element-grant-shield';

export { MovementCostElement } from './rule-element-movement-cost';

export { LanguageAccess, LanguageCount, LanguageElement } from './rule-element-language';

export { ActorTraitsElement } from './rule-element-actor-traits';

export { AdjustStrikeElement, StrikeElement, StrikeProperty } from './rule-element-strike';

export { NoteElement } from './rule-element-note';

export { CriticalHitCheckElement } from './rule-element-critical-hit-check';

export { PersistentFlatCheckElement } from './rule-element-persistent-flat-check';

export {
  CreatureCount,
  CriticalCondition,
  CriticalDamageAmountType,
  CriticalDamageTargetType,
  CriticalDurationType,
  CriticalEffectElement,
  CriticalEffectKind,
  CriticalTrigger,
  CriticalSaveStatistic,
} from './rule-element-critical-effect';

export type { CriticalDuration, CriticalSave } from './rule-element-critical-effect';

export { CriticalRangeElement, NaturalRoll } from './rule-element-critical-range';

export { CriticalWeaknessElement } from './rule-element-critical-weakness';

export { HitEffectElement, HitEffectKind } from './rule-element-hit-effect';

export { FlankingOverrideElement, LatchElement, ReactionBlockElement } from './rule-element-positioning';

export { CriticalSpecializationElement } from './rule-element-critical-specialization';

export {
  SpecialStatisticBase,
  SpecialStatisticBaseSchema,
  SpecialStatisticElement,
  SpecialStatisticItemCasting,
  SpecialStatisticType,
} from './rule-element-special-statistic';

export {
  FastHealingElement,
  FastHealingType,
  HealingBonusElement,
  LoseHitPointsElement,
  TempHPElement,
  TurnStartSaveElement,
  TurnStartSaveTarget,
} from './rule-element-healing';

export { BattleFormBracket, BattleFormElement, BattleFormVariant, FormMovement } from './rule-element-battle-form';

export { CreatureSizeElement, SizeSteps } from './rule-element-creature-size';

export { AuraAffects, AuraElement, AuraEvent } from './rule-element-aura';

export {
  AdjustDegreeOfSuccessElement,
  AdjustedCheck,
  RollKept,
  RollTwiceElement,
  SubstituteEffect,
  SubstitutedRoll,
  SubstituteRollElement,
} from './rule-element-rolls';

export { DamageAlterationElement, DamageDiceCategory, DamageDiceElement, DamageProperty } from './rule-element-damage';

export {
  DeitySpellsElement,
  FOCUS_POOL_MAX,
  FocusPoints,
  FocusPoolElement,
  FocusPoolPoints,
  FocusSpellsElement,
  GrantedSpell,
  ListSpellsElement,
  PoolSpellsElement,
  RepertoireCountElement,
  RepertoireDeitySpellsElement,
  InnateSpellsElement,
  RepertoireSpellsElement,
  SignatureSpellsElement,
  SLOT_COUNT_MAX,
  SlotCount,
  SlotRank,
  SpellcastingEntryElement,
  SpellPreparation,
  SpellSlotsElement,
} from './rule-element-spellcasting';

export {
  ArmorCategory,
  FAVORED_WEAPON,
  MartialCategory,
  MartialKind,
  MartialProficiencyElement,
  ProficiencyElement,
  ChoiceSelector,
  isChoiceSelector,
  RaisedRank,
  WeaponCategory,
} from './rule-element-proficiency';

export { contentBundles } from './content-bundle-write';

export type { ContentBundles, EntryTexts, LocaleTexts } from './content-bundle-write';

export { putUnsupportedPacks, unsupportedPacksOf } from './unsupported-packs';

export { rollOptionIssues } from './roll-option-check';

export type { RollOptionIssue } from './roll-option-check';
