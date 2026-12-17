import { FormulaMessage } from '@pioneer/rules/formula';
import type { ResolveReference, TextPosition } from '@pioneer/rules/formula';
import { summarisePredicate, Truth } from '@pioneer/rules/predicate';
import { DamageProperty, RuleElementKey } from '@pioneer/rules/rule-elements';
import type {
  AdjustDegreeOfSuccessElement,
  CriticalSpecializationElement,
  DamageAlterationElement,
  DamageDiceElement,
  NoteElement,
  RollTwiceElement,
} from '@pioneer/rules/rule-elements';
import { DiceCount } from '@pioneer/rules/sdk';
import { message } from '@pioneer/shared/kernel';
import type { MessageDescriptor } from '@pioneer/shared/kernel';

import { EffectChange, EffectStatusKind, SpecializationKind } from './effect-line';
import type {
  CriticalSpecializationEffect,
  DamageAlterationEffect,
  DamageDiceEffect,
  DegreeAdjustmentEffect,
  EffectLine,
  EffectStatus,
  LineBase,
  NoteEffect,
  RollTwiceEffect,
} from './effect-line';
import { labelOf } from './modifier';
import { itemScopeOf, ruleIdOf } from './rule-in-play';
import type { ItemScope, ModifierInputs, RuleInPlay } from './rule-in-play';
import { truthOf, valueOf } from './rule-value';
import type { ValueFailure } from './rule-value';

/** The elements whose line is worded from the element alone, with no breakdown line behind it. */
export const ROLL_ELEMENT_KEYS: ReadonlySet<RuleElementKey> = new Set([
  RuleElementKey.Note,
  RuleElementKey.DamageDice,
  RuleElementKey.AdjustDegreeOfSuccess,
  RuleElementKey.RollTwice,
  RuleElementKey.DamageAlteration,
  RuleElementKey.CriticalSpecialization,
]);

/** What these lines read besides the rule: the facts predicates test, and the formula references' values. */
export interface ElementReading {
  readonly modifiers: ModifierInputs;
  readonly resolve: (item: ItemScope) => ResolveReference;
}

/** The rule an element is on, whether it counts, and what its formulas read. */
interface Placed {
  readonly rule: RuleInPlay;
  readonly status: EffectStatus;
  readonly reading: ElementReading;
}

const APPLIED: EffectStatus = { kind: EffectStatusKind.Applied };

/**
 * Whether the element counts: applied, or conditional when its predicate depends on facts nobody supplied. One whose
 * predicate fails gives no line, as on the sheet.
 */
function statusOf(rule: RuleInPlay, { modifiers }: ElementReading): EffectStatus | undefined {
  const { predicate, display } = rule.element;
  const truth = truthOf(predicate, modifiers.facts);

  // A specialization is tested against the weapon it is used with, whose options the summary does not hold.
  const weaponDependent = rule.element.key === RuleElementKey.CriticalSpecialization;

  if (truth === Truth.False && !weaponDependent) {
    return undefined;
  }

  if (predicate !== undefined && truth !== Truth.True) {
    return {
      kind: EffectStatusKind.Conditional,
      summary: summarisePredicate(predicate, modifiers.facts, display?.summary),
    };
  }

  return APPLIED;
}

/** Why a line has no value: its formula failed, or gave a value out of range. */
interface Refusal {
  readonly ok: false;
  readonly error: MessageDescriptor;
  readonly position: TextPosition | undefined;
}

function failed({ error, position }: Refusal | ValueFailure): EffectStatus {
  return { kind: EffectStatusKind.Failed, error, position };
}

function baseOf({ rule, status }: Placed): LineBase {
  return { rule: ruleIdOf(rule), label: labelOf(rule), origin: rule.origin, status };
}

function noteEffect(element: NoteElement, placed: Placed): NoteEffect {
  return {
    ...baseOf(placed),
    change: EffectChange.Note,
    targets: element.selectors,
    title: element.title,
    text: element.text,
    outcome: element.outcome ?? [],
  };
}

/** The most dice a count holds. */
const MOST_DICE = 32_767;

/** A dice count a formula gave. */
interface Counted {
  readonly ok: true;
  readonly dice: DiceCount;
}

/** The dice count a formula gives, rounded down and at least 0; or why it has none (a count out of range fails). */
function diceOf(
  { rule, reading }: Placed,
  value: NonNullable<DamageDiceElement['diceNumber']>,
): Counted | Refusal | ValueFailure {
  const outcome = valueOf(value, reading.resolve(itemScopeOf(rule)));

  if (!outcome.ok) {
    return outcome;
  }

  const dice = DiceCount.safeParse(Math.max(0, Math.floor(outcome.value)));

  if (!dice.success) {
    return { ok: false, error: message(FormulaMessage.OutOfRange, { maximum: MOST_DICE }), position: undefined };
  }

  return { ok: true, dice: dice.data };
}

function damageDiceEffect(element: DamageDiceElement, placed: Placed): DamageDiceEffect {
  const counted = element.diceNumber === undefined ? undefined : diceOf(placed, element.diceNumber);
  const base = baseOf(placed);

  return {
    ...base,
    status: counted?.ok === false ? failed(counted) : base.status,
    change: EffectChange.DamageDice,
    targets: element.selectors,
    dice: counted?.ok === true ? counted.dice : undefined,
    die: element.dieSize,
    damageType: element.damageType,
    category: element.category,
    critical: element.critical === true,
    ignoresResistance: element.ignoreResistance === true,
    perWeaponDie: element.perWeaponDie === true,
    retype: element.override?.damageType,
  };
}

function degreeAdjustmentEffect(element: AdjustDegreeOfSuccessElement, placed: Placed): DegreeAdjustmentEffect {
  return {
    ...baseOf(placed),
    change: EffectChange.DegreeAdjustment,
    targets: element.selectors,
    adjustment: element.adjustment,
    checkType: element.checkType,
  };
}

function rollTwiceEffect(element: RollTwiceElement, placed: Placed): RollTwiceEffect {
  return { ...baseOf(placed), change: EffectChange.RollTwice, targets: element.selectors, keep: element.keep };
}

function damageAlterationEffect(element: DamageAlterationElement, placed: Placed): DamageAlterationEffect {
  const base = { ...baseOf(placed), change: EffectChange.DamageAlteration, targets: element.selectors };

  if (element.property === DamageProperty.DamageType) {
    return { ...base, alteration: { property: element.property, value: element.value } };
  }

  const outcome = valueOf(element.value, placed.reading.resolve(itemScopeOf(placed.rule)));
  const alteration = { property: element.property, mode: element.mode, value: outcome.ok ? outcome.value : undefined };

  return outcome.ok ? { ...base, alteration } : { ...base, status: failed(outcome), alteration };
}

function specializationKind(element: CriticalSpecializationElement): SpecializationKind {
  if (element.grievous === true) {
    return SpecializationKind.Grievous;
  }

  if (element.alternate === true) {
    return SpecializationKind.Alternate;
  }

  return element.etched === true ? SpecializationKind.Etched : SpecializationKind.Group;
}

function criticalSpecializationEffect(
  element: CriticalSpecializationElement,
  placed: Placed,
): CriticalSpecializationEffect {
  return { ...baseOf(placed), change: EffectChange.CriticalSpecialization, kind: specializationKind(element) };
}

/** The line of a note, a degree adjustment or fortune and misfortune. */
function checkLine(element: RuleInPlay['element'], placed: Placed): EffectLine | undefined {
  if (element.key === RuleElementKey.Note) {
    return noteEffect(element, placed);
  }

  if (element.key === RuleElementKey.AdjustDegreeOfSuccess) {
    return degreeAdjustmentEffect(element, placed);
  }

  return element.key === RuleElementKey.RollTwice ? rollTwiceEffect(element, placed) : undefined;
}

/** The line of damage dice, a damage alteration or a critical specialization. */
function damageLine(element: RuleInPlay['element'], placed: Placed): EffectLine | undefined {
  if (element.key === RuleElementKey.DamageDice) {
    return damageDiceEffect(element, placed);
  }

  if (element.key === RuleElementKey.DamageAlteration) {
    return damageAlterationEffect(element, placed);
  }

  return element.key === RuleElementKey.CriticalSpecialization
    ? criticalSpecializationEffect(element, placed)
    : undefined;
}

/** The line of a roll element, or nothing when its predicate fails (or the rule is another kind of element). */
export function rollElementLine(rule: RuleInPlay, reading: ElementReading): EffectLine | undefined {
  const status = statusOf(rule, reading);

  if (status === undefined) {
    return undefined;
  }

  const placed: Placed = { rule, status, reading };

  return checkLine(rule.element, placed) ?? damageLine(rule.element, placed);
}
