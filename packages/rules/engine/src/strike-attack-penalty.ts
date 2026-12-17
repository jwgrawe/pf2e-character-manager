import { RuleElementKey } from '@pioneer/rules/rule-elements';
import type { ModifierValue, RuleNumber } from '@pioneer/rules/rule-elements';
import { Modifier } from '@pioneer/rules/sdk';
import type { Origin } from '@pioneer/rules/sdk';

import type { RuleInPlay } from './rule-in-play';
import { ownsStrike, reaches } from './strike-targets';
import type { StrikeTargets } from './strike-targets';

/** The multiple attack penalty a Strike's later attacks take, as `MultipleAttackPenalty` elements set it, and what gives it. */
export interface AttackPenalty {
  /** The penalty on the second attack, zero or less; the third takes twice as much. */
  readonly second: Modifier;
  readonly origin: Origin;
}

/**
 * `penalty` or, when `rule` is a `MultipleAttackPenalty` element that reaches the Strike's attack and is gentler (nearer
 * zero) than `penalty`, the penalty it gives. The best step applies, as in Foundry. An element whose formula has no
 * value is ignored.
 */
export function attackPenalizedBy(
  penalty: AttackPenalty | undefined,
  rule: RuleInPlay,
  using: {
    readonly targets: StrikeTargets;
    readonly read: (rule: RuleInPlay, value: ModifierValue) => RuleNumber | undefined;
  },
): AttackPenalty | undefined {
  const { element } = rule;

  if (
    element.key !== RuleElementKey.MultipleAttackPenalty ||
    !reaches(element.selectors, using.targets.attack, ownsStrike(rule, using.targets))
  ) {
    return penalty;
  }

  const read = using.read(rule, element.value);
  const step = read === undefined ? undefined : Modifier.safeParse(read);

  return step?.success !== true || step.data > 0 || (penalty !== undefined && step.data <= penalty.second)
    ? penalty
    : { second: step.data, origin: rule.origin };
}
