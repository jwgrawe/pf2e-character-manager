export { type ArmorInputs, CHECK_PENALTY } from './armor-bonus';

export { type BaseTerm, BaseTermKind, TermSign } from './base-term';

export {
  type BreakdownLine,
  InactiveReason,
  type LabelName,
  LabelParam,
  type LineStatus,
  LineStatusKind,
  type Modifier,
  type ModifierLabel,
  type OverrideLine,
  OverridePhase,
  type OverrideStatus,
  OverrideStatusKind,
  SuppressionReason,
} from './breakdown';

export { deriveStatistics, type StatisticContent } from './derive-statistics';

export { itemCasting, specialStatistics } from './special-statistics';

export type { ItemCasting, ItemSpell } from './special-statistics';

export { damageTargetOf } from './damage-target';

export { ETCHED_ATTACK, ETCHED_DAMAGE } from './strike-targets';

export {
  damageDice,
  deriveStrikes,
  type MultipleAttackPenalty,
  multipleAttackPenalty,
  type Strike,
  type StrikeRulesInput,
  type StrikeDamage,
} from './strikes';

export {
  type AdjustmentLine,
  type CriticalHitCheckLine,
  type PersistentFlatCheckLine,
  type Defences,
  type DefenceStatus,
  DefenceStatusKind,
  deriveDefences,
  type ImmunityLine,
} from './defences';

export { statisticContent, variantRulesInPlay } from './statistic-content';

export { EngineMessage } from './messages';

export {
  inventoryItemOf,
  type ModifierInputs,
  NO_MODIFIERS,
  NO_SITUATION,
  RuleId,
  ruleIdOf,
  RuleInPlay,
  type RollContext,
  Delivery,
} from './rule-in-play';

export { martialSelectorsOf } from './martial-proficiencies';

export { ranksInPlay, withRanksInPlay } from './ranks-in-play';

export { type ResolvedDamageNode, resolveDamageNode } from './inline-damage';

export { type ResolvedDamageFormula, resolveDamageFormula } from './resolve-damage-formula';

export { type SpellAtRank, type SpellCast, spellAtRank } from './spell-at-rank';

export { type AncestryVision, type SenseInPlay, sensesInPlay } from './senses-in-play';

export {
  type FlankingOverride,
  type Latch,
  type PositioningInPlay,
  positioningInPlay,
  type ReactionBlock,
} from './positioning-in-play';

export {
  type FlankingCheck,
  flankingCheck,
  type LatchOutcome,
  latchOutcome,
  type PositioningLine,
  PositioningEffect,
  positioningLines,
  type ReactionCheck,
  reactionCheck,
  type Reactor,
} from './positioning-effects';

export { type LiftedRestriction, liftedRestrictions } from './lifted-restrictions';

export {
  type RankSlots,
  type SlotPool,
  type SpellcastingInPlay,
  type SpellSlots,
  spellcastingInPlay,
} from './spellcasting-in-play';

export {
  type MovementCostReduction,
  type SpeedFloor,
  type StatisticFailure,
  type StatisticResult,
  type StatisticValue,
} from './statistic-result';

export { type ClassInputs, type StatisticInputs, StatisticInputsJson } from './statistic-inputs';

export { type WeaponInputs } from './source-inputs';

export { default as engineMessages } from './i18n/en.json';

export { rollSituation, type RollSituation } from './roll-situation';

export {
  type RecoveryInPlay,
  type LostHitPointsInPlay,
  type SizeInPlay,
  type TemporaryHitPointsInPlay,
  type VitalsInPlay,
  type VitalsScope,
  gearSize,
  vitalsInPlay,
} from './vitals-in-play';

export type { HitEffect } from './strike-hit-effects';

export {
  type CriticalEffect,
  type CriticalRange,
  type CriticalWeakness,
  type ExtraDice,
  NoteRoll,
  type StrikeNote,
  type StrikeRules,
  type RuleSplash,
  type StrikeScope,
  strikeRules,
} from './strike-rules';

export { adjustStrike } from './adjust-strike';

export {
  type AlterableItem,
  type AlterationProblem,
  type AlteredItem,
  alterItem,
  DIE_FACES,
  type ItemNumbers,
  type PotencyChange,
  potencyAfter,
} from './item-alterations';

export { levelPotency } from './level-potency';

export { type AlteredAction, alterAction } from './altered-action';

export {
  type ActionCandidate,
  type ActionOrigin,
  ActionOriginKind,
  ActionStatus,
  type AvailableAction,
  availableActions,
  type AvailableActionsInput,
} from './available-actions';

export { appliesAutomatically, type TriggerableAbility, triggeredAbilities } from './triggered-abilities';

export { type FormReplacement, FormSource } from './statistic-result';

export {
  type ActorTraitsEffect,
  type BattleFormEffect,
  type CriticalSpecializationEffect,
  type DamageAdjustmentEffect,
  type DamageAlteration,
  type DamageAlterationEffect,
  type DamageDiceEffect,
  type DegreeAdjustmentEffect,
  EffectChange,
  type EffectLine,
  EffectMode,
  type EffectStatus,
  EffectStatusKind,
  type ImmunityEffect,
  type ModifierEffect,
  type NoteEffect,
  type NotSummarisedEffect,
  type RecoveryEffect,
  type RollTwiceEffect,
  type SenseEffect,
  type SetEffect,
  type SizeEffect,
  type TempHitPointsEffect,
  type StrikeEffect,
  type AdjustStrikeEffect,
  SpecializationKind,
} from './effect-line';

export { FIST_DAMAGE, FIST_TRAITS } from './strike-fist';
export { WeaponRoll, weaponDomains } from './weapon-domains';

export { type EffectScope, summariseEffects, type SummarisedEntry } from './effect-summary';

export { battleFormInPlay, factsUnderForm, type FormInPlay } from './battle-form';

export { type ShieldInPlay, shieldsInPlay } from './granted-shields';

export { applyMovementCost, movementCostsInPlay, type MovementCostInPlay } from './movement-cost';
export { applySpeedFloor, SpeedFloorKind } from './speed-floor';

export {
  type DegreeAdjustment,
  type DegreeAdjustmentLine,
  type RollEffects,
  type RollEffectStatus,
  RollEffectStatusKind,
  requiredSubstitution,
  rollEffectsSpent,
  type RollTwiceLine,
  type SubstituteRollLine,
} from './roll-effects';

export { companionProficiencyBonus, deriveCompanionStatistics } from './companion-statistics';

export { deriveFamiliarStatistics } from './familiar-statistics';

export { FamiliarAbility, FamiliarSense, FamiliarSpeed } from './familiar-statistic-types';

export type { FamiliarInputs, FamiliarStatistics, MasterSaves } from './familiar-statistic-types';

export { companionTiersFromFeats } from './companion-tier-feats';

export { CompanionSource } from './companion-statistic-types';

export type {
  CompanionInputs,
  CompanionLine,
  CompanionStatistic,
  CompanionStatistics,
  CompanionStrike,
} from './companion-statistic-types';

export { engineMessageLoaders } from './message-loaders';
