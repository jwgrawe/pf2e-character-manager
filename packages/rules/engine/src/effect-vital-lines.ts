import { summarisePredicate, Truth } from '@pioneer/rules/predicate';
import { FastHealingType, RuleElementKey } from '@pioneer/rules/rule-elements';
import type {
  ActorTraitsElement,
  BattleFormElement,
  CreatureSizeElement,
  FastHealingElement,
  TempHPElement,
} from '@pioneer/rules/rule-elements';
import type { HitPoints } from '@pioneer/rules/sdk';

import { SuppressionReason } from './breakdown';
import { EffectChange, EffectStatusKind } from './effect-line';
import type {
  ActorTraitsEffect,
  BattleFormEffect,
  EffectLine,
  EffectStatus,
  RecoveryEffect,
  SizeEffect,
  TempHitPointsEffect,
} from './effect-line';
import { labelOf } from './modifier';
import { ruleIdOf } from './rule-in-play';
import type { RuleInPlay } from './rule-in-play';
import { truthOf } from './rule-value';
import { hitPointsOf } from './vitals-in-play';
import type { AmountReading } from './vitals-in-play';

/** What a vitals or form line is read against: the character and the rules in play. */
export type VitalReading = AmountReading;

/** A rule whose line is being built, the status its predicate gives it, and what it is read against. */
interface Context {
  readonly rule: RuleInPlay;
  readonly status: EffectStatus;
  readonly reading: VitalReading;
}

const APPLIED: EffectStatus = { kind: EffectStatusKind.Applied };

/** The rule's status from its predicate; none when the predicate fails, as the sheet gives nothing then. */
function predicateStatus({ element }: RuleInPlay, { facts }: VitalReading['modifiers']): EffectStatus | undefined {
  const { predicate, display } = element;
  const truth = truthOf(predicate, facts);

  if (truth === Truth.False) {
    return undefined;
  }

  return truth === Truth.Unknown && predicate !== undefined
    ? { kind: EffectStatusKind.Conditional, summary: summarisePredicate(predicate, facts, display?.summary) }
    : APPLIED;
}

function baseOf({ rule }: Context): Pick<EffectLine, 'rule' | 'label' | 'origin'> {
  return { rule: ruleIdOf(rule), label: labelOf(rule), origin: rule.origin };
}

/** Whether a rule is a `TempHP` or `FastHealing` element of one kind, which do not add up. */
type SameKind = (element: RuleInPlay['element']) => boolean;

/** Fast healing and temporary Hit Points do not add up: a rule of the same kind that gives more beats this one. */
function beatenBy(own: Context, amount: HitPoints | undefined, sameKind: SameKind): EffectStatus {
  const { rule, status, reading } = own;
  const { modifiers } = reading;

  if (amount === undefined || status.kind !== EffectStatusKind.Applied) {
    return status;
  }

  for (const other of modifiers.rules) {
    const { element } = other;

    if (
      other !== rule &&
      sameKind(element) &&
      (element.key === RuleElementKey.TempHP || element.key === RuleElementKey.FastHealing) &&
      truthOf(element.predicate, modifiers.facts) === Truth.True
    ) {
      const theirs = hitPointsOf(other, element.value, reading);

      if (theirs !== undefined && theirs > amount) {
        return { kind: EffectStatusKind.Suppressed, by: ruleIdOf(other), reason: SuppressionReason.Stacking };
      }
    }
  }

  return status;
}

const isTempHp: SameKind = ({ key }) => key === RuleElementKey.TempHP;

function tempHpLine(element: TempHPElement, own: Context): TempHitPointsEffect {
  const amount = hitPointsOf(own.rule, element.value, own.reading);

  return { ...baseOf(own), change: EffectChange.TempHp, amount, status: beatenBy(own, amount, isTempHp) };
}

function recoveryLine(element: FastHealingElement, own: Context): RecoveryEffect {
  const amount = hitPointsOf(own.rule, element.value, own.reading);
  const type = element.type ?? FastHealingType.FastHealing;

  const sameKind: SameKind = (other) =>
    other.key === RuleElementKey.FastHealing && (other.type ?? FastHealingType.FastHealing) === type;

  return {
    ...baseOf(own),
    change: EffectChange.Recovery,
    type,
    amount,
    deactivatedBy: element.deactivatedBy ?? [],
    status: beatenBy(own, amount, sameKind),
  };
}

function sizeLine(element: CreatureSizeElement, own: Context): SizeEffect {
  const line: SizeEffect = { ...baseOf(own), change: EffectChange.Size, to: element.value, status: own.status };

  return element.maximumSize === undefined ? line : { ...line, maximumSize: element.maximumSize };
}

function formLine(element: BattleFormElement, own: Context): BattleFormEffect {
  const line: BattleFormEffect = { ...baseOf(own), change: EffectChange.BattleForm, status: own.status };

  return element.form.size === undefined ? line : { ...line, size: element.form.size };
}

function traitsLine(element: ActorTraitsElement, own: Context): ActorTraitsEffect {
  const removed = element.remove ?? [];

  return {
    ...baseOf(own),
    change: EffectChange.ActorTraits,
    // A removal wins over an addition, as the character's traits do.
    added: (element.add ?? []).filter((trait) => !removed.includes(trait)),
    removed,
    status: own.status,
  };
}

/** The elements `vitalLine` words. */
export const VITAL_KEYS: ReadonlySet<RuleElementKey> = new Set([
  RuleElementKey.TempHP,
  RuleElementKey.FastHealing,
  RuleElementKey.CreatureSize,
  RuleElementKey.BattleForm,
  RuleElementKey.ActorTraits,
]);

/**
 * The line of a `TempHP`, `FastHealing`, `CreatureSize`, `BattleForm` or `ActorTraits` element; none for another
 * element, and none when the element's predicate fails. Fast healing and temporary Hit Points beaten by a larger one
 * are suppressed.
 */
export function vitalLine(rule: RuleInPlay, reading: VitalReading): EffectLine | undefined {
  const status = predicateStatus(rule, reading.modifiers);

  return status === undefined ? undefined : elementLine(rule.element, { rule, status, reading });
}

function elementLine(element: RuleInPlay['element'], own: Context): EffectLine | undefined {
  if (element.key === RuleElementKey.TempHP) {
    return tempHpLine(element, own);
  }

  if (element.key === RuleElementKey.FastHealing) {
    return recoveryLine(element, own);
  }

  if (element.key === RuleElementKey.CreatureSize) {
    return sizeLine(element, own);
  }

  if (element.key === RuleElementKey.BattleForm) {
    return formLine(element, own);
  }

  return element.key === RuleElementKey.ActorTraits ? traitsLine(element, own) : undefined;
}
