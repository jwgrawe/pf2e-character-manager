import type { ModifierInputs, RuleInPlay } from '@pioneer/rules/engine';
import { predicateOptions } from '@pioneer/rules/predicate';
import { RollOption } from '@pioneer/rules/sdk';
import type { HitPoints } from '@pioneer/rules/sdk';

import { currentHitPoints } from './hit-point-edits';
import { HANDS_MAX, handsInUse } from './item-carry';
import type { Carried } from './item-carry';
import type { HitPointsState } from './play-state';

/** The option a rule reads for the Hit Points left, as a whole percent of the maximum: `option:hp-percent:<n>`. */
const HP_PERCENT = 'option:hp-percent';

/** The option for the hands left free, an exact count (`hands-free:1`) and a number to compare (`option:hands-free:1`). */
const HANDS_FREE = 'hands-free';

const PERCENT = 100;

/** `hands-free:<n>` and `option:hands-free:<n>`: the hands `items` leave free of the two a character has. */
export function handsFreeOptions(items: ReadonlyArray<Carried>): ReadonlyArray<RollOption> {
  const free = Math.max(0, HANDS_MAX - handsInUse(items));

  return [`${HANDS_FREE}:${free}`, `option:${HANDS_FREE}:${free}`].map((option) => RollOption.parse(option));
}

/**
 * `option:hp-percent:<n>`: the Hit Points left as a whole percent of `max`, rounded down but never 0 while any are
 * left; none without a maximum.
 */
export function hitPercentOptions(hp: HitPointsState, max: HitPoints): ReadonlyArray<RollOption> {
  if (max <= 0) {
    return [];
  }

  const left = currentHitPoints(hp, max);
  const percent = left > 0 ? Math.max(1, Math.floor((left * PERCENT) / max)) : 0;

  return [RollOption.parse(`${HP_PERCENT}:${percent}`)];
}

/**
 * `inPlay` with the Hit Point percent set as a fact when a rule reads it. The maximum comes from `maxOf`, a derivation
 * without the percent, so a rule that reads it cannot be what the maximum depends on.
 */
export function withHitPercent<Rules extends ModifierInputs>(
  inPlay: Rules,
  hp: HitPointsState,
  maxOf: (without: Rules) => HitPoints | undefined,
): Rules {
  if (!readsHitPercent(inPlay.rules)) {
    return inPlay;
  }

  const max = maxOf(inPlay);

  return max === undefined ? inPlay : { ...inPlay, facts: inPlay.facts.plus(hitPercentOptions(hp, max)) };
}

/** Whether any of `rules` reads the Hit Point percent, so the maximum is worth deriving to give it. */
export function readsHitPercent(rules: ReadonlyArray<RuleInPlay>): boolean {
  return rules.some(({ element }) =>
    element.predicate === undefined ? false : predicateOptions(element.predicate).has(RollOption.parse(HP_PERCENT)),
  );
}
