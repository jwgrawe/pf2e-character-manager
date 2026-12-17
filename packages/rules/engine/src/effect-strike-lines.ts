import { summarisePredicate, Truth } from '@pioneer/rules/predicate';
import { StrikeProperty } from '@pioneer/rules/rule-elements';
import type { AdjustStrikeElement, StrikeElement } from '@pioneer/rules/rule-elements';
import { Slug } from '@pioneer/rules/sdk';

import { EffectChange, EffectStatusKind, StrikeReach } from './effect-line';
import type { AdjustStrikeEffect, EffectStatus, StrikeEffect } from './effect-line';
import { itemLevelOf } from './item-alterations';
import { labelOf } from './modifier';
import { ruleIdOf } from './rule-in-play';
import type { ModifierInputs, RuleInPlay } from './rule-in-play';
import { truthOf, valueOf } from './rule-value';
import { FIST_DAMAGE, FIST_TRAITS } from './strike-fist';

const APPLIED: EffectStatus = { kind: EffectStatusKind.Applied };

/** Applied, or conditional on facts nobody supplied; undefined when the predicate fails. */
function predicateStatus(
  element: StrikeElement | AdjustStrikeElement,
  { facts }: ModifierInputs,
): EffectStatus | undefined {
  const { predicate, display } = element;
  const truth = truthOf(predicate, facts);

  if (truth === Truth.False) {
    return undefined;
  }

  return truth === Truth.Unknown && predicate !== undefined
    ? { kind: EffectStatusKind.Conditional, summary: summarisePredicate(predicate, facts, display?.summary) }
    : APPLIED;
}

const FIST_SLUG = Slug.parse('fist');

/** A `Strike` element's line: the fist, or an attack of its own; undefined when it gives no Strike. */
export function strikeEffect(
  rule: RuleInPlay,
  element: StrikeElement,
  inputs: ModifierInputs,
): StrikeEffect | undefined {
  const status = predicateStatus(element, inputs);
  const { slug, category, damage, traits = [], range } = element;

  if (status === undefined) {
    return undefined;
  }

  const base = { rule: ruleIdOf(rule), label: labelOf(rule), origin: rule.origin, status };

  if (element.fist === true) {
    return {
      ...base,
      change: EffectChange.Strike,
      fist: true,
      slug: FIST_SLUG,
      category: 'unarmed',
      traits: FIST_TRAITS,
      damage: FIST_DAMAGE,
    };
  }

  if (slug === undefined || category === undefined || damage === undefined) {
    return undefined;
  }

  const line: StrikeEffect = { ...base, change: EffectChange.Strike, fist: false, slug, category, traits, damage };

  return range === undefined ? line : { ...line, range };
}

/** Which Strikes an adjustment reaches, as its `strikes` and `etched` fields say. */
function reachOf({ etched, strikes }: AdjustStrikeElement): StrikeReach {
  if (etched === true) {
    return StrikeReach.Etched;
  }

  return strikes === undefined ? StrikeReach.All : StrikeReach.Some;
}

/** An `AdjustStrike` element's line; a reach or range formula without a value is a failed line. */
export function adjustStrikeEffect(
  rule: RuleInPlay,
  element: AdjustStrikeElement,
  inputs: ModifierInputs,
): AdjustStrikeEffect | undefined {
  const status = predicateStatus(element, inputs);

  if (status === undefined) {
    return undefined;
  }

  const line = {
    change: EffectChange.AdjustStrike,
    rule: ruleIdOf(rule),
    label: labelOf(rule),
    origin: rule.origin,
    property: element.property,
    mode: element.mode,
    reach: reachOf(element),
  } as const;

  if (element.property !== StrikeProperty.RangeIncrement && element.property !== StrikeProperty.Reach) {
    return { ...line, value: element.value, status };
  }

  const outcome = valueOf(element.value, itemLevelOf(rule.itemLevel));

  return outcome.ok
    ? { ...line, value: outcome.value, status }
    : {
        ...line,
        value: undefined,
        status: { kind: EffectStatusKind.Failed, error: outcome.error, position: outcome.position },
      };
}
