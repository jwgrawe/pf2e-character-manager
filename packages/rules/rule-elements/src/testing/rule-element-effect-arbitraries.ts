import { DamageType, DegreeChange, Size } from '@pioneer/rules/core';
import { validFormulaText } from '@pioneer/rules/core/testing';
import type { JsonObject } from '@pioneer/rules/core/testing';
import { array, boolean, constant, constantFrom, integer, oneof, record, uniqueArray, uuid } from 'fast-check';
import type { Arbitrary } from 'fast-check';

import { AuraAffects, AuraEvent } from '../rule-element-aura';
import { SIZE_STEPS_MAX } from '../rule-element-creature-size';
import { FastHealingType, TurnStartSaveTarget } from '../rule-element-healing';
import { AdjustedCheck, RollKept } from '../rule-element-rolls';
import { SpecialStatisticType } from '../rule-element-special-statistic';
import {
  anyOf,
  element,
  LIST_MAX,
  modifierValue,
  slugText,
  SMALLINT_MAX,
  targets,
  withOptional,
} from './rule-element-arbitrary-kit';

const feet = integer({ min: 0, max: SMALLINT_MAX });
const damageType = anyOf(DamageType);

const fastHealing = element(
  'FastHealing',
  { value: modifierValue },
  { type: anyOf(FastHealingType), deactivatedBy: uniqueArray(damageType, { minLength: 1, maxLength: LIST_MAX }) },
);

const tempHp = element('TempHP', { value: modifierValue });

const loseHitPoints = element('LoseHitPoints', { value: modifierValue }, { recoverable: boolean() });

const specialStatistic = element(
  'SpecialStatistic',
  { slug: slugText, extends: constant('class-dc') },
  { type: anyOf(SpecialStatisticType) },
);

const healingBonus = element('HealingBonus', { value: modifierValue });

const turnStartSave = element('TurnStartSave', { against: anyOf(TurnStartSaveTarget) });

const creatureSize = element(
  'CreatureSize',
  { value: oneof(anyOf(Size), integer({ min: -SIZE_STEPS_MAX, max: SIZE_STEPS_MAX })) },
  {
    resizeEquipment: boolean(),
    maximumSize: anyOf(Size),
    reach: oneof(record({ override: feet }), record({ add: feet })),
  },
);

const SPELL_RANK_MAX = 10;

/** A few of the statistics a form sets, each left out or present. */
const formStatistics = record(
  { size: anyOf(Size), tempHP: modifierValue, speeds: record({ fly: feet, swim: feet }, { requiredKeys: [] }) },
  { requiredKeys: [] },
);

const formBracket = record(
  { start: integer({ min: 1, max: SPELL_RANK_MAX }), size: anyOf(Size) },
  { requiredKeys: ['start'] },
);

const battleForm = element(
  'BattleForm',
  { form: formStatistics },
  { brackets: array(formBracket, { maxLength: LIST_MAX }) },
);

const DEGREE_FIELDS = ['all', 'criticalFailure', 'failure', 'success', 'criticalSuccess'];
const ROLL_MAX = 99;

/** Some of the degrees, each with a change; never none. */
const adjustment: Arbitrary<JsonObject> = record(
  Object.fromEntries(DEGREE_FIELDS.map((field) => [field, anyOf(DegreeChange)])),
  { requiredKeys: [] },
).filter((fields) => Object.keys(fields).length > 0);

const adjustDegreeOfSuccess = element(
  'AdjustDegreeOfSuccess',
  { selectors: targets, adjustment },
  { checkType: anyOf(AdjustedCheck) },
);

const rollTwice = element('RollTwice', { selectors: targets, keep: anyOf(RollKept) });

const substituteRoll = element('SubstituteRoll', {
  selectors: targets,
  slug: slugText,
  value: integer({ min: 1, max: ROLL_MAX }),
});

const auraEffect = withOptional(record({ effect: uuid() }), {
  affects: anyOf(AuraAffects),
  includesSelf: boolean(),
  events: uniqueArray(anyOf(AuraEvent), { minLength: 1, maxLength: LIST_MAX }),
});

const aura = element(
  'Aura',
  { radius: oneof(feet, validFormulaText) },
  {
    slug: slugText,
    traits: uniqueArray(slugText, { maxLength: LIST_MAX }),
    effects: array(auraEffect, { maxLength: LIST_MAX }),
  },
);

const FLAT_DC_MAX = 20;

const criticalHitCheck = element('CriticalHitCheck', {
  selectors: targets,
  dc: integer({ min: 1, max: FLAT_DC_MAX }),
});

const criticalWeakness = element('CriticalWeakness', {
  selectors: targets,
  type: damageType,
  value: integer({ min: 1, max: SMALLINT_MAX }),
});

const timedDuration = record({
  type: constant('time'),
  count: integer({ min: 1, max: SMALLINT_MAX }),
  unit: constantFrom('round', 'minute', 'hour', 'day'),
});

const criticalDuration = oneof(constant({ type: 'next-turn-end' }), constant({ type: 'permanent' }), timedDuration);

const criticalCondition = record({
  kind: constant('condition'),
  condition: constantFrom('clumsy', 'deafened', 'immobilized', 'slowed'),
  duration: criticalDuration,
});

const criticalArmorDamage = record({
  kind: constant('damage'),
  damageType,
  amount: constant({ type: 'equal' }),
  target: constant({ type: 'armor' }),
});

const criticalRange = element('CriticalRange', { selectors: targets, natural: integer({ min: 2, max: 19 }) });

const criticalEffect = element('CriticalEffect', {
  selectors: targets,
  effect: oneof(criticalCondition, criticalArmorDamage),
});

const hitCondition = record({
  kind: constant('condition'),
  condition: constantFrom('frightened', 'off-guard', 'dazzled'),
});

const hitSpeedPenalty = record({ kind: constant('speed-penalty'), feet: integer({ min: 0, max: SMALLINT_MAX }) });

const hitEffect = element('HitEffect', {
  selectors: targets,
  effect: oneof(hitCondition, hitSpeedPenalty, constant({ kind: 'no-step' })),
  duration: criticalDuration,
});

const flankingOverride = element('FlankingOverride', { feet });

const reactionBlock = element('ReactionBlock', { unlessLevelHigher: boolean() });

const latch = element('Latch', { speedPenalty: feet, duration: criticalDuration });

const persistentFlatCheck = element(
  'PersistentFlatCheck',
  {
    damageTypes: uniqueArray(damageType, { minLength: 1, maxLength: LIST_MAX }),
    dc: integer({ min: 1, max: FLAT_DC_MAX }),
  },
  { assistedDc: integer({ min: 1, max: FLAT_DC_MAX }) },
);

/** The effect-group elements, for `ruleElementJson` to draw from. */
export const effectElements: ReadonlyArray<Arbitrary<JsonObject>> = [
  fastHealing,
  tempHp,
  loseHitPoints,
  specialStatistic,
  healingBonus,
  turnStartSave,
  creatureSize,
  battleForm,
  adjustDegreeOfSuccess,
  rollTwice,
  substituteRoll,
  aura,
  criticalHitCheck,
  criticalWeakness,
  criticalEffect,
  criticalRange,
  hitEffect,
  flankingOverride,
  reactionBlock,
  latch,
  persistentFlatCheck,
];
