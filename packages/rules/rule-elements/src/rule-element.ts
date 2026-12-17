// oxlint-disable import/max-dependencies -- The union of every rule element schema, so it grows with RuleElementKey.
import { RULES_MAX, RulesMessage } from '@pioneer/rules/core';
import { issueParams, message } from '@pioneer/shared/kernel';
import type { MessageDescriptor } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { ActorTraitsElement } from './rule-element-actor-traits';
import { AuraElement } from './rule-element-aura';
import { RuleElementKey } from './rule-element-base';
import { BattleFormElement, CreatureSizeElement } from './rule-element-creature-size';
import { CriticalEffectElement } from './rule-element-critical-effect';
import { CriticalHitCheckElement } from './rule-element-critical-hit-check';
import { CriticalRangeElement } from './rule-element-critical-range';
import { CriticalSpecializationElement } from './rule-element-critical-specialization';
import { CriticalWeaknessElement } from './rule-element-critical-weakness';
import { DamageAlterationElement, DamageDiceElement } from './rule-element-damage';
import { ImmunityElement, ResistanceElement, WeaknessElement } from './rule-element-defences';
import { GrantShieldElement } from './rule-element-grant-shield';
import {
  FastHealingElement,
  HealingBonusElement,
  LoseHitPointsElement,
  TempHPElement,
  TurnStartSaveElement,
} from './rule-element-healing';
import { HitEffectElement } from './rule-element-hit-effect';
import { ItemAlterationElement } from './rule-element-item-alteration';
import { LanguageElement } from './rule-element-language';
import { LiftRestrictionElement } from './rule-element-lift-restriction';
import { MovementCostElement } from './rule-element-movement-cost';
import { NoteElement } from './rule-element-note';
import {
  AdjustModifierElement,
  ChangeElement,
  DexterityCapElement,
  FlatModifierElement,
  MultipleAttackPenaltyElement,
} from './rule-element-numbers';
import { PersistentFlatCheckElement } from './rule-element-persistent-flat-check';
import { FlankingOverrideElement, LatchElement, ReactionBlockElement } from './rule-element-positioning';
import { MartialProficiencyElement, ProficiencyBonusElement, ProficiencyElement } from './rule-element-proficiency';
import { AdjustDegreeOfSuccessElement, RollTwiceElement, SubstituteRollElement } from './rule-element-rolls';
import { SenseElement } from './rule-element-sense';
import { SpecialStatisticElement } from './rule-element-special-statistic';
import {
  DeitySpellsElement,
  FocusPoolElement,
  FocusSpellsElement,
  InnateSpellsElement,
  ListSpellsElement,
  PoolSpellsElement,
  RepertoireCountElement,
  RepertoireDeitySpellsElement,
  RepertoireSpellsElement,
  SignatureSpellsElement,
  SpellcastingEntryElement,
  SpellSlotsElement,
} from './rule-element-spellcasting';
import { AdjustStrikeElement, StrikeElement } from './rule-element-strike';
import { ChoiceSetElement, GrantItemElement, RollOptionElement } from './rule-element-structure';

const KNOWN_KEYS: ReadonlySet<unknown> = new Set(Object.values(RuleElementKey));

/** Rule elements Pioneer reads, one schema per `key`. Further groups join this union as they land. */
const Element = z.discriminatedUnion('key', [
  GrantItemElement,
  ChoiceSetElement,
  RollOptionElement,
  ItemAlterationElement,
  FlatModifierElement,
  AdjustModifierElement,
  ChangeElement,
  DexterityCapElement,
  MultipleAttackPenaltyElement,
  ProficiencyElement,
  MartialProficiencyElement,
  ProficiencyBonusElement,
  ImmunityElement,
  WeaknessElement,
  ResistanceElement,
  SpellcastingEntryElement,
  SenseElement,
  SpellSlotsElement,
  PoolSpellsElement,
  DeitySpellsElement,
  ListSpellsElement,
  SignatureSpellsElement,
  FocusSpellsElement,
  FocusPoolElement,
  RepertoireCountElement,
  RepertoireDeitySpellsElement,
  InnateSpellsElement,
  RepertoireSpellsElement,
  LanguageElement,
  ActorTraitsElement,
  StrikeElement,
  AdjustStrikeElement,
  CriticalSpecializationElement,
  DamageDiceElement,
  DamageAlterationElement,
  NoteElement,
  FastHealingElement,
  TempHPElement,
  LoseHitPointsElement,
  SpecialStatisticElement,
  HealingBonusElement,
  TurnStartSaveElement,
  CreatureSizeElement,
  BattleFormElement,
  AdjustDegreeOfSuccessElement,
  RollTwiceElement,
  SubstituteRollElement,
  AuraElement,
  LiftRestrictionElement,
  MovementCostElement,
  GrantShieldElement,
  CriticalHitCheckElement,
  PersistentFlatCheckElement,
  CriticalWeaknessElement,
  CriticalEffectElement,
  CriticalRangeElement,
  HitEffectElement,
  FlankingOverrideElement,
  ReactionBlockElement,
  LatchElement,
]);

/** Names the `key` when the value is an object whose `key` is a string Pioneer does not know. */
const KeyedValue = z.looseObject({ key: z.string().brand<'RuleKey'>() });

function unknownKeyMessage(keyed: z.output<typeof KeyedValue>): MessageDescriptor | undefined {
  return KNOWN_KEYS.has(keyed.key) ? undefined : message(RulesMessage.UnknownElement, { key: keyed.key });
}

/**
 * One rule element: a data instruction on a content entry (ADR-0008). An unknown `key` is an
 * error naming that key, so an importer can report the Foundry element it cannot translate.
 */
export const RuleElement: z.ZodType<RuleElement> = z
  .unknown()
  .check((context) => {
    const keyed = KeyedValue.safeParse(context.value);
    const unknown = keyed.success ? unknownKeyMessage(keyed.data) : undefined;

    if (unknown !== undefined) {
      context.issues.push({ code: 'custom', input: context.value, path: ['key'], ...issueParams(unknown) });
    }
  })
  .pipe(Element);

export type RuleElement = z.output<typeof Element>;

/** A content entry's `rules`: its elements in order (an origin's `RuleIndex` points into it). */
export const RuleElements = z.array(RuleElement).max(RULES_MAX);

export type RuleElements = ReadonlyArray<RuleElement>;
