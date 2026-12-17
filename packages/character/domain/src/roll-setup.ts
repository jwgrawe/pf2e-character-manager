import { LineStatusKind } from '@pioneer/rules/engine';
import type { BreakdownLine, RollContext, StatisticValue } from '@pioneer/rules/engine';
import type { ToggleSlot } from '@pioneer/rules/grants';
import { predicateOptions } from '@pioneer/rules/predicate';
import { Trait } from '@pioneer/rules/sdk';

import type { RollFeat } from './roll-feats';

/** What a roll of one statistic offers, and what it makes of the choices so far (rules-engine.md, "Conditional lines"). */
export interface RollSetup {
  /** The statistic with the situation chosen counted, and the `RollOption` toggles as the character has them. */
  readonly statistic: StatisticValue;
  /** The conditional lines the roll may claim the situation of, as the sheet shows them, whatever is chosen. */
  readonly conditional: ReadonlyArray<BreakdownLine>;
  /** The character's `RollOption` toggles that move a line of the statistic, with their state. */
  readonly toggles: ReadonlyArray<ToggleSlot>;
  /**
   * The traits a source may carry that a line of the statistic reads (`option:fear`), for the player to say what the
   * roll is made against, with the traits the context already carries. Empty when no line reads one.
   */
  readonly sourceTraits: ReadonlyArray<Trait>;
  /** The spellshape feats the character holds that a cast of this statistic may apply; none for any other roll. */
  readonly castFeats: ReadonlyArray<RollFeat>;
  /** The finisher feats the character holds that a Strike of this statistic may be made as; none for any other roll. */
  readonly finishers: ReadonlyArray<RollFeat>;
}

/** The traits the conditional `lines` read as `option:<trait>`, then the ones `context` carries, each once. */
export function sourceTraitsOf(
  lines: ReadonlyArray<BreakdownLine>,
  context: RollContext | undefined,
): ReadonlyArray<Trait> {
  const read = lines.flatMap(({ status }) =>
    status.kind === LineStatusKind.Conditional ? [...predicateOptions(status.when)] : [],
  );

  const named = read.flatMap((option) => {
    const [namespace, name, ...rest] = option.split(':');
    const trait = Trait.safeParse(name);

    return namespace === 'option' && rest.length === 0 && trait.success ? [trait.data] : [];
  });

  return [...new Set([...named, ...(context?.traits ?? [])])];
}
