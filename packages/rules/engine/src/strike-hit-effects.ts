import { RuleElementKey } from '@pioneer/rules/rule-elements';
import type { CriticalDuration, CriticalSave, CriticalTrigger, HitEffectElement } from '@pioneer/rules/rule-elements';
import type { Origin } from '@pioneer/rules/sdk';

import type { RuleInPlay } from './rule-in-play';
import { ownsStrike, reaches } from './strike-targets';
import type { StrikeTargets } from './strike-targets';

/** What a hit with a Strike does to its target (frightened 1, a Speed penalty, no Step), and the rule it comes from. */
export interface HitEffect {
  readonly effect: HitEffectElement['effect'];
  /** What makes it happen; any hit when absent. */
  readonly trigger?: CriticalTrigger | undefined;
  readonly duration?: CriticalDuration | undefined;
  /** The save that prevents it, when the target has one. */
  readonly save?: CriticalSave | undefined;
  readonly origin: Origin;
}

/** `effects` with what `rule` adds to them: the effect of a `HitEffect` element that reaches the Strike's damage. */
export function hitAffectedBy(
  effects: ReadonlyArray<HitEffect>,
  rule: RuleInPlay,
  targets: StrikeTargets,
): ReadonlyArray<HitEffect> {
  const { element } = rule;

  return element.key === RuleElementKey.HitEffect &&
    reaches(element.selectors, targets.damage, ownsStrike(rule, targets))
    ? [
        ...effects,
        {
          effect: element.effect,
          trigger: element.trigger,
          duration: element.duration,
          save: element.save,
          origin: rule.origin,
        },
      ]
    : effects;
}
