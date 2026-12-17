/** The leaves of the rules model: what the rule elements and the content model both build on. */
export {
  ACTION_COUNT,
  AUTO_APPLY_NEEDS_EVENT,
  ActionCategory,
  ActionCount,
  ActionData,
  ActionMode,
  Frequency,
  FrequencyPeriod,
  Skills,
  TriggerEvent,
  TriggerEventType,
  UP_TO_MAX,
  Uses,
  isVariableCost,
  triggerFields,
} from './action';

export { Activation, ActivationName, Activations } from './activation';

export {
  ATTRIBUTE_MODIFIER_MAX,
  ATTRIBUTE_MODIFIER_MIN,
  Attribute,
  AttributeBoost,
  AttributeModifier,
  AttributeModifiers,
  AttributeModifiersWire,
  AttributeSchema,
  Attributes,
} from './attribute';

export { CompanionKind, companionRollOption } from './companion-kind';

export {
  ConditionChange,
  ConditionData,
  ConditionDc,
  ConditionEffect,
  ConditionEnding,
  ConditionGroup,
  ConditionRemoval,
  ConditionRemovalEffect,
  ConditionStage,
  ConditionTrigger,
  ConditionValues,
  removesConditions,
} from './condition';

export {
  ChoiceValue,
  ContentId,
  ContentKey,
  ContentPackId,
  EntrySlug,
  LORE_CHOICE_PREFIX,
  LORE_NAME_MAX_LENGTH,
  LORE_TOPIC_MAX,
  LoreChoice,
  LoreText,
  PackId,
  Slug,
  contentId,
  contentIdOf,
  contentKey,
  contentPackId,
  entrySlug,
  loreTopicSlug,
  slugKind,
  slugName,
} from './content-id';

export { ContentKind, ContentKindSchema } from './content-kind';

export { ContentText, EntryTextField } from './content-text';

export { DamageFormula, RolledFormula, SpellDamageFormula } from './damage-formula';

export {
  DAMAGE_GROUP_TYPES,
  DamageAdjustment,
  DamageAdjustmentSubject,
  DamageAdjustmentTarget,
  DamageAdjustmentTargetSchema,
  DamageContext,
  DamageContextSchema,
  DamageExceptions,
  DamageGroup,
  DamageGroupSchema,
  DamageType,
  DamageTypeData,
  DamageTypeSchema,
} from './damage';

export { DegreeChange, DegreeChangeSchema, DegreeOfSuccess, DegreeOfSuccessSchema } from './degree-of-success';

export {
  DisplayCategory,
  DisplayCategorySchema,
  DisplayHints,
  ExternalId,
  ExternalIds,
  Rarity,
  RaritySchema,
} from './entry-fields';

export {
  FamiliarAbilityData,
  FamiliarAbilityPrerequisite,
  FamiliarAbilityType,
  FamiliarFeature,
  FamiliarKind,
  FamiliarPrerequisiteType,
  UNMAPPED_PREREQUISITES,
  familiarAbilityOf,
} from './familiar-ability';

export { FormEffects, spellEffectId } from './form-effects';

export type { SpellEffectEntry } from './form-effects';

export {
  REFERENCE_CATALOGUE,
  ReferenceKind,
  ReferencePattern,
  ReferenceScope,
  isSourceReference,
  knownReference,
} from './formula-reference';

export type { KnownReference, ReferenceDefinition, SourceReference } from './formula-reference';

export { ActorFormulaSource, FormulaSource, formulaIssues, formulaProblems } from './formula-source';

export type { FormulaProblem } from './formula-source';

export {
  FOUNDRY_REFERENCES,
  FoundryReferencePattern,
  fromFoundryBadgePath,
  fromFoundryPath,
} from './foundry-reference';

export type { FoundryReference } from './foundry-reference';

export { jsonEntries } from './json-bounds';

export type { JsonValue } from './json-bounds';

export { LanguageCount } from './language-count';

export { ArmorCategory, WeaponCategory } from './martial-category';

export { RulesMessage } from './messages';

export { ModifierType, ModifierTypeSchema } from './modifier-type';

export {
  ConditionValue,
  EventRef,
  InventoryItemId,
  ItemState,
  Origin,
  OriginHop,
  OriginHopKind,
  OverrideNote,
  RuleIndex,
  parentOptions,
} from './origin';

export {
  Bulk,
  BulkCount,
  BulkWeight,
  Coin,
  Hardness,
  ItemCount,
  MaterialGrade,
  Price,
  Usage,
  UsageHands,
  UsageType,
  physicalFields,
} from './physical-item';

export { flattenPredicate, tabledRule } from './predicate-table';

export type { PredicateTableJson, TableJson } from './predicate-table';

export {
  PREDICATE_DEPTH_MAX,
  Predicate,
  PredicateNumber,
  PredicateStatement,
  isPredicateComparison,
  isRollOptionOperand,
  isRollOptionStatement,
  predicateOf,
} from './predicate';

export type { ComparisonOperands, PredicateComparison, PredicateCompound } from './predicate';

export { Proficiency, ProficiencyBonusFormula, ProficiencyBonusTable, ProficiencySchema } from './proficiency';

export {
  ActionCost,
  ActionCostSchema,
  AreaKind,
  AreaKindSchema,
  BlockKind,
  CheckDc,
  DamageCategory,
  DamageCategorySchema,
  DamageInstance,
  DurationCount,
  DurationUnit,
  DurationUnitSchema,
  InlineKind,
  InlineLabel,
  RICH_TEXT_CONTAINERS_MAX,
  RICH_TEXT_DEPTH_MAX,
  RichText,
  RichTextHeadingLevel,
  RichTextString,
  TextMark,
  TextMarkSchema,
} from './rich-text';

export type {
  ActionCostNode,
  BlockNode,
  CheckNode,
  CheckOutcomes,
  DamageNode,
  DurationNode,
  HeadingNode,
  InlineContent,
  InlineNode,
  LineBreakNode,
  ListNode,
  ParagraphNode,
  RefNode,
  RuleNode,
  TableNode,
  TemplateNode,
  TextNode,
} from './rich-text';

export { NamespaceKind, NamespaceKindSchema, RollOptionNamespace, RollOptionNamespaces } from './roll-option-namespace';

export { RollOption, RollOptionTail } from './roll-option';

export { RuleElementKey } from './rule-key';

export { RULES_MAX, RuleReferences, unconditionalGrants } from './rule-reference';

export { RuleSlug } from './rule-slug';

export {
  EtchingRestriction,
  FUNDAMENTAL_RUNE_ITEMS,
  FundamentalRune,
  PROPERTY_RUNES_MAX,
  PropertyRuneEnergies,
  PropertyRunes,
  RUNE_GRADE_MAX,
  ReinforcingGrade,
  RuneData,
  RuneGrade,
  RuneType,
  RunedItem,
} from './rune';

export { Domain, SaveSelector, Selector, SkillSelector, SlotKey, ToggleKey } from './selector';

export { SenseAcuity, SenseAcuitySchema, SenseData } from './sense';

export { Size, SizeSchema } from './size';

export { AonUrl, BookId, PageNumber, SourceKind, SourceRef, SourceTitle, WebUrl } from './source-ref';

export { SpellPreparation } from './spell-preparation';

export { SPELL_RANK_MAX, SpellRank } from './spell-rank';

export { MagicTradition, MagicTraditionSchema, SpellcastingTraditionData } from './spellcasting-tradition';

export { Charges, STAFF_CANTRIP, StaffRank, StaffSpells, staffCharges } from './staff';

export type { StaffRankSpells } from './staff';

export {
  SOURCE_SLUG_MAX,
  StatisticData,
  StatisticDefinition,
  StatisticId,
  StatisticKind,
  StatisticKindSchema,
  StatisticPer,
} from './statistic';

export { DamageException, Immunity, Trait, TraitData, traitId } from './trait';

export { uniqueItems } from './unique-items';

export {
  ArmorClass,
  CONTENT_LEVEL_MAX,
  ContentLevel,
  DamageAmount,
  Dc,
  Feet,
  HitPoints,
  LEVEL_MAX,
  LEVEL_MIN,
  Level,
  Miles,
  Modifier,
} from './units';

export {
  AmmunitionType,
  BaseWeapon,
  DiceCount,
  DieSize,
  ItemBonus,
  PersistentDamage,
  WeaponDamage,
  WeaponData,
  WeaponGroup,
  WeaponRunes,
} from './weapon';
