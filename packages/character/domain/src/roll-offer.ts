import { LineStatusKind, rollSituation } from '@pioneer/rules/engine';
import type { BreakdownLine, StatisticValue } from '@pioneer/rules/engine';
import type { ToggleSlot } from '@pioneer/rules/grants';
import { predicateOptions } from '@pioneer/rules/predicate';
import type { Predicate, RollOption } from '@pioneer/rules/sdk';

import type { EquippedRules } from './equipped';

/** What a roll of a statistic offers: the lines to claim and the toggles to flip. */
export interface RollOffer {
  /** The conditional lines the roll may claim the situation of. */
  readonly conditional: ReadonlyArray<BreakdownLine>;
  /** The character's `RollOption` toggles that move a line of the statistic. */
  readonly toggles: ReadonlyArray<ToggleSlot>;
}

/** What a roll of a statistic offers on `statistic`, the derivation the roll starts from. */
export function offerFor(statistic: StatisticValue, rules: EquippedRules): RollOffer {
  const { conditional, options } = rollSituation(statistic);
  const toggles = rules.toggles.filter(({ option }) => options.has(option));
  const stood = new Set(toggles.map(({ option }) => option));

  return {
    toggles,
    conditional: conditional.filter(
      ({ status }) => status.kind === LineStatusKind.Conditional && !standsFor(status.when, stood),
    ),
  };
}

/** Whether every option `when` reads has a toggle of its own, so a toggle on the line would only repeat it. */
function standsFor(when: Predicate, stood: ReadonlySet<RollOption>): boolean {
  const read = predicateOptions(when);

  return read.size > 0 && [...read].every((option) => stood.has(option));
}
