import {
  ActionCost,
  AreaKind,
  DamageCategory,
  DieSize,
  DurationUnit,
  MagicTradition,
  Proficiency,
  SPELL_RANK_MAX,
} from '@pioneer/rules/core';
import {
  damageFormulaText,
  damageType,
  LIST_MAX,
  positive,
  richTextJson,
  saveSelectorText,
  skillSelectorText,
  slugText,
  smallint,
  withOptional,
  withTrigger,
} from '@pioneer/rules/core/testing';
import type { JsonObject } from '@pioneer/rules/core/testing';
import {
  array,
  boolean,
  constant,
  constantFrom,
  integer,
  oneof,
  record,
  shuffledSubarray,
  tuple,
  uniqueArray,
} from 'fast-check';
import type { Arbitrary } from 'fast-check';

import { BadgeReevaluation, EffectBadgeType, EffectCategory, EffectDurationType, EffectExpiry } from '../effect';
import { DamageKind, HeighteningType } from '../spell';
import {
  CastTimeType,
  SpellDurationEnd,
  SpellDurationType,
  SpellRangeType,
  SpellTimeUnit,
  TurnOwner,
} from '../spell-casting';
import { TargetCountWord, TargetKind, TargetQualifier, TargetWithin, TargetYou } from '../spell-targets';

const spellRank: Arbitrary<number> = integer({ min: 1, max: SPELL_RANK_MAX });

const actionCost: Arbitrary<string> = constantFrom(...Object.values(ActionCost));
const spellTimeUnit: Arbitrary<string> = constantFrom(...Object.values(SpellTimeUnit));
const AREA_KINDS_BUT_LINE = Object.values(AreaKind).filter((kind) => kind !== AreaKind.Line);
const areaKindButLine: Arbitrary<string> = constantFrom(...AREA_KINDS_BUT_LINE);
const targetKind: Arbitrary<string> = constantFrom(...Object.values(TargetKind));
const targetQualifiers: Arbitrary<Array<string>> = shuffledSubarray(Object.values(TargetQualifier));
const targetWithin: Arbitrary<string> = constantFrom(...Object.values(TargetWithin));
const targetYou: Arbitrary<string> = constantFrom(...Object.values(TargetYou));
const TURN_ENDS = Object.values(SpellDurationEnd).filter((end) => end !== SpellDurationEnd.DailyPreparations);
const turnEnd: Arbitrary<string> = constantFrom(...TURN_ENDS);
const turnOwner: Arbitrary<string> = constantFrom(...Object.values(TurnOwner));
const dieSize: Arbitrary<string> = constantFrom(...Object.values(DieSize));
const MILES_MAX = 1000;
const passiveDefense: Arbitrary<string> = oneof(constant('ac'), saveSelectorText);
const damageCategory: Arbitrary<string> = constantFrom(...Object.values(DamageCategory));
const damageKinds: Arbitrary<Array<string>> = shuffledSubarray(Object.values(DamageKind), { minLength: 1 });
const traditions: Arbitrary<Array<string>> = shuffledSubarray(Object.values(MagicTradition));
const proficiency: Arbitrary<string> = constantFrom(...Object.values(Proficiency));
const traits: Arbitrary<Array<string>> = uniqueArray(slugText, { maxLength: LIST_MAX });

/** A range from fewer actions to more. */
const actionRange: Arbitrary<JsonObject> = constantFrom(
  { type: CastTimeType.Actions, cost: ActionCost.One, upTo: ActionCost.Two },
  { type: CastTimeType.Actions, cost: ActionCost.One, upTo: ActionCost.Three },
  { type: CastTimeType.Actions, cost: ActionCost.Two, upTo: ActionCost.Three },
);

const spellTime = { count: positive, unit: spellTimeUnit };
const actionsCastTime = record({ type: constant(CastTimeType.Actions), cost: actionCost });
const timedCastTime = record({ type: constant(CastTimeType.Time), ...spellTime });

const eitherCastTime = record({
  type: constant(CastTimeType.Either),
  options: tuple(actionsCastTime, timedCastTime),
});

const castTime: Arbitrary<JsonObject> = oneof(actionsCastTime, actionRange, timedCastTime, eitherCastTime);

/** Whole and half miles. */
const miles: Arbitrary<number> = integer({ min: 1, max: MILES_MAX * 2 }).map((halves) => halves / 2);

const singleRange: Arbitrary<JsonObject> = oneof(
  record({ type: constant(SpellRangeType.Feet), feet: smallint }),
  record({ type: constant(SpellRangeType.Miles), miles }),
  constant({ type: SpellRangeType.Touch }),
  constant({ type: SpellRangeType.Planetary }),
  constant({ type: SpellRangeType.Interplanar }),
  constant({ type: SpellRangeType.Unlimited }),
);

const range: Arbitrary<JsonObject> = oneof(
  singleRange,
  record({ type: constant(SpellRangeType.Either), options: array(singleRange, { minLength: 2, maxLength: 3 }) }),
);

const line: Arbitrary<JsonObject> = record({ shape: constant(AreaKind.Line), size: smallint });

/** Only a line has a width. */
const area: Arbitrary<JsonObject> = oneof(
  withOptional(record({ shape: areaKindButLine, size: smallint }), { details: richTextJson }),
  withOptional(line, { width: smallint, details: richTextJson }),
);

const targetDetails = { qualifiers: targetQualifiers, traits, triggering: boolean() };
const numbered: Arbitrary<JsonObject> = record({ count: positive, of: targetKind });
const anyNumber: Arbitrary<JsonObject> = record({ count: constant(TargetCountWord.Any), of: targetKind });

const allWithin: Arbitrary<JsonObject> = record({
  count: constant(TargetCountWord.All),
  within: targetWithin,
  of: targetKind,
});

/** A number of targets, maybe "up to" it; any number; or all of them, in the area or within range. */
const target: Arbitrary<JsonObject> = oneof(
  withOptional(numbered, { upTo: boolean(), ...targetDetails }),
  withOptional(anyNumber, targetDetails),
  withOptional(allWithin, targetDetails),
);

const someTargets: Arbitrary<Array<JsonObject>> = array(target, { minLength: 1, maxLength: LIST_MAX });

const targets: Arbitrary<JsonObject> = withOptional(record({ any: someTargets }), {
  plus: someTargets,
  you: targetYou,
});

const timedDuration: Arbitrary<JsonObject> = record({ type: constant(SpellDurationType.Time), ...spellTime });
const untilTurn: Arbitrary<JsonObject> = record({ type: constant(SpellDurationType.Until), until: turnEnd });

const rolledDuration: Arbitrary<JsonObject> = record({
  type: constant(SpellDurationType.Rolled),
  dice: positive,
  die: dieSize,
  unit: spellTimeUnit,
});

/** A time is up to it or sustained up to it, never both. */
const singleDuration: Arbitrary<JsonObject> = oneof(
  timedDuration,
  record({ type: constant(SpellDurationType.Time), ...spellTime, upTo: boolean() }),
  record({ type: constant(SpellDurationType.Time), ...spellTime, sustained: boolean() }),
  rolledDuration,
  constant({ type: SpellDurationType.Sustained }),
  withOptional(untilTurn, { of: turnOwner }),
  constant({ type: SpellDurationType.Until, until: SpellDurationEnd.DailyPreparations }),
  constant({ type: SpellDurationType.Unlimited }),
  constant({ type: SpellDurationType.Varies }),
);

const duration: Arbitrary<JsonObject> = oneof(
  singleDuration,
  record({ type: constant(SpellDurationType.Either), options: array(singleDuration, { minLength: 2, maxLength: 3 }) }),
);

const save: Arbitrary<JsonObject> = record({ statistic: saveSelectorText, basic: boolean() });

/** A save, the passive defence it is against, or both. */
const defense: Arbitrary<JsonObject> = oneof(
  record({ save }),
  record({ against: passiveDefense }),
  record({ save, against: passiveDefense }),
);

/** Casting fields at `rank`, with every optional one sometimes present. */
function castingJson(rank: number): Arbitrary<JsonObject> {
  return withOptional(record({ rank: constant(rank), time: castTime }), {
    range,
    area,
    targets,
    duration,
    defense,
    cost: richTextJson,
    requirements: richTextJson,
  });
}

/** A spell's damage formula, sometimes adding the caster's spellcasting attribute modifier. */
const spellDamageFormula: Arbitrary<string> = tuple(damageFormulaText, constantFrom('', ' + @spellcasting.attr')).map(
  ([formula, modifier]) => `${formula}${modifier}`,
);

const materials: Arbitrary<Array<string>> = uniqueArray(constantFrom('silver', 'cold-iron', 'adamantine'), {
  minLength: 1,
});

/** A damage part; with no damage type it is untyped. */
function damagePart(key: string): Arbitrary<JsonObject> {
  const required = record({ key: constant(key), formula: spellDamageFormula, kinds: damageKinds });

  return withOptional(required, { damageType, category: damageCategory, materials });
}

const damageKeys: Arbitrary<Array<string>> = uniqueArray(slugText, { maxLength: LIST_MAX });

function damageParts(keys: ReadonlyArray<string>): Arbitrary<Array<JsonObject>> {
  return tuple(...keys.map((key) => damagePart(key)));
}

const anyDamageParts: Arbitrary<Array<JsonObject>> = damageKeys.chain((keys) => damageParts(keys));

function damageIncrease(key: string): Arbitrary<JsonObject> {
  return record({ key: constant(key), formula: damageFormulaText });
}

/** Interval heightening adding to some of `keys`. */
function intervalHeightening(keys: ReadonlyArray<string>): Arbitrary<JsonObject> {
  const increases = shuffledSubarray([...keys]).chain((picked) => tuple(...picked.map((key) => damageIncrease(key))));

  const required = record({
    type: constant(HeighteningType.Interval),
    interval: integer({ min: 1, max: SPELL_RANK_MAX - 1 }),
    damage: increases,
  });

  return withOptional(required, { area: smallint });
}

function heightenedRank(rank: number): Arbitrary<JsonObject> {
  // Each heightened rank changes something: its duration here, and any of the rest.
  return withOptional(record({ rank: constant(rank), duration }), { damage: anyDamageParts, range, area, targets });
}

/** Fixed heightening at distinct ranks above `rank`, which must be below 10th. */
function fixedHeightening(rank: number): Arbitrary<JsonObject> {
  const above = Array.from({ length: SPELL_RANK_MAX - rank }, (_unused, index) => rank + index + 1);
  const picked = shuffledSubarray(above, { minLength: 1, maxLength: above.length });
  const ranks = picked.chain((chosen) => tuple(...chosen.map((at) => heightenedRank(at))));

  return record({ type: constant(HeighteningType.Fixed), ranks });
}

function heightening(rank: number, keys: ReadonlyArray<string>): Arbitrary<JsonObject> {
  return rank < SPELL_RANK_MAX ? oneof(intervalHeightening(keys), fixedHeightening(rank)) : intervalHeightening(keys);
}

function spellDataAt(rank: number, keys: ReadonlyArray<string>): Arbitrary<JsonObject> {
  const own = withOptional(record({ traditions, damage: damageParts(keys) }), {
    heightening: heightening(rank, keys),
    counteraction: boolean(),
  });

  return tuple(castingJson(rank), own).map(([casting, fields]) => Object.assign(casting, fields));
}

/** A spell's `data`: heightening refers only to its damage parts and ranks above its own. */
export const spellData: Arbitrary<JsonObject> = tuple(spellRank, damageKeys).chain(([rank, keys]) =>
  spellDataAt(rank, keys),
);

const ritualCheck: Arbitrary<JsonObject> = withOptional(
  record({ skills: uniqueArray(skillSelectorText, { minLength: 1, maxLength: LIST_MAX }) }),
  { proficiency },
);

const secondaryCasting: Arbitrary<JsonObject> = record({
  checks: array(ritualCheck, { maxLength: LIST_MAX }),
  casters: smallint,
});

function ritualDataAt(rank: number): Arbitrary<JsonObject> {
  const checks = record({ primary: ritualCheck, secondary: secondaryCasting });

  return tuple(castingJson(rank), checks).map(([casting, fields]) => Object.assign(casting, fields));
}

export const ritualData: Arbitrary<JsonObject> = spellRank.chain((rank) => ritualDataAt(rank));

export const spellcastingTraditionData: Arbitrary<JsonObject> = record({ skill: skillSelectorText });

const BADGE_MIN = -10;
const BADGE_MAX = 10;
const BADGE_BOUNDS = 3;
const badgeNumber: Arbitrary<number> = integer({ min: BADGE_MIN, max: BADGE_MAX });
const badgeLabels: Arbitrary<Array<string>> = array(constant('Stage'), { maxLength: LIST_MAX });

function counterBadgeOf([min = 0, value = 0, max = 0]: ReadonlyArray<number>): Arbitrary<JsonObject> {
  return withOptional(record({ type: constant(EffectBadgeType.Counter), value: constant(value) }), {
    min: constant(min),
    max: constant(max),
    labels: badgeLabels,
    loop: boolean(),
  });
}

/** A counter starting between its bounds. */
const counterBadge: Arbitrary<JsonObject> = array(badgeNumber, { minLength: BADGE_BOUNDS, maxLength: BADGE_BOUNDS })
  .map((numbers) => numbers.toSorted((left, right) => left - right))
  .chain((bounds) => counterBadgeOf(bounds));

const formulaBadge: Arbitrary<JsonObject> = withOptional(
  record({ type: constant(EffectBadgeType.Formula), formula: damageFormulaText }),
  { reevaluate: constantFrom(...Object.values(BadgeReevaluation)) },
);

const timedEffect: Arbitrary<JsonObject> = record({
  type: constant(EffectDurationType.Time),
  count: positive,
  unit: constantFrom(...Object.values(DurationUnit)),
});

const effectExpiry: Arbitrary<string> = constantFrom(...Object.values(EffectExpiry));
const effectCategory: Arbitrary<string> = constantFrom(...Object.values(EffectCategory));

const effectDuration: Arbitrary<JsonObject> = oneof(
  withOptional(timedEffect, { expiry: effectExpiry, sustained: boolean() }),
  record({
    type: constant(EffectDurationType.Turn),
    expiry: constantFrom(EffectExpiry.TurnStart, EffectExpiry.TurnEnd),
  }),
  constant({ type: EffectDurationType.Encounter }),
  constant({ type: EffectDurationType.Unlimited }),
  record({ type: constant(EffectDurationType.Uses), count: positive }),
);

const untriggeredEffect: Arbitrary<JsonObject> = withOptional(
  record({ category: effectCategory, duration: effectDuration }),
  {
    badge: oneof(counterBadge, formulaBadge),
  },
);

export const effectData: Arbitrary<JsonObject> = withTrigger(untriggeredEffect);
