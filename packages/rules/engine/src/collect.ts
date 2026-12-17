import { FormulaValue } from '@pioneer/rules/formula';
import { summarisePredicate, Truth } from '@pioneer/rules/predicate';
import type { PredicateFacts } from '@pioneer/rules/predicate';
import type { ModifierTarget } from '@pioneer/rules/rule-elements';
import { Domain, StatisticKind } from '@pioneer/rules/sdk';
import type { StatisticDefinition } from '@pioneer/rules/sdk';

import { InactiveReason, LineStatusKind, SuppressionReason } from './breakdown';
import type { BreakdownLine, LineStatus } from './breakdown';
import { EngineMessage } from './messages';
import type { Adjustment, ModifierRules, ModifierSource } from './modifier';
import type { RuleId } from './rule-in-play';
import { changed, outOfRange, truthOf, valueOf } from './rule-value';
import type { RuleContext, ValueFailure } from './rule-value';
import { stack } from './stacking';

/** The domain every statistic belongs to. */
const ALL = Domain.parse('all');

/**
 * Whether any of `targets` reaches the statistic: its selector, one of its domains, or `all`. `all` means every check
 * and DC, so a value such as Hit Points or a Speed is not reached by it.
 */
export function reaches(targets: ReadonlyArray<ModifierTarget>, definition: StatisticDefinition): boolean {
  const everything = definition.kind === StatisticKind.Value ? [] : [ALL];
  const reached: ReadonlySet<string> = new Set([definition.selector, ...everything, ...definition.domains]);

  return targets.some((target) => reached.has(target));
}

/** An adjustment whose result left the safe integer range; a number has no formula position to point at. */
const OUT_OF_RANGE: LineStatus = {
  kind: LineStatusKind.Failed,
  error: outOfRange(EngineMessage.AdjustmentOutOfRange),
  position: undefined,
};

function failed({ error, position }: ValueFailure): LineStatus {
  return { kind: LineStatusKind.Failed, error, position };
}

/** One adjustment's effect: the new value, or the status that ends the line there (suppressed or failed). */
type Step =
  { readonly value: FormulaValue } | { readonly value: FormulaValue | undefined; readonly status: LineStatus };

/** Collects, adjusts, gates and stacks the modifiers that reach one statistic. */
class Collection {
  readonly #context: RuleContext;
  readonly #adjustments: ReadonlyArray<Adjustment>;
  readonly #situation: ReadonlySet<RuleId>;

  public constructor(context: RuleContext, adjustments: ReadonlyArray<Adjustment>, situation: ReadonlySet<RuleId>) {
    this.#context = context;
    this.#adjustments = adjustments;
    this.#situation = situation;
  }

  /** The line for one modifier before stacking: applied, inactive, conditional, failed or suppressed by adjustment. */
  public line(source: ModifierSource): BreakdownLine {
    const { modifier } = source;
    const outcome = valueOf(source.value, this.#context.resolve(source.item));

    if (!outcome.ok) {
      return { modifier, value: undefined, adjustedBy: [], status: failed(outcome) };
    }

    return this.#adjust(source, FormulaValue.parse(outcome.value));
  }

  /** Runs each adjustment that finds the modifier, in order, until one suppresses it or fails. */
  #adjust(source: ModifierSource, written: FormulaValue): BreakdownLine {
    const { modifier } = source;
    let value = written;
    const adjustedBy: Array<RuleId> = [];

    for (const adjustment of this.#adjustments.filter(({ slug }) => slug === undefined || slug === modifier.slug)) {
      adjustedBy.push(adjustment.id);
      const step = this.#step(adjustment, value);

      if ('status' in step) {
        return { modifier, value: step.value, adjustedBy, status: step.status };
      }

      ({ value } = step);
    }

    return { modifier, value, adjustedBy, status: this.#gate(source) };
  }

  #step(adjustment: Adjustment, value: FormulaValue): Step {
    const { change } = adjustment;

    if (change.suppress) {
      return {
        value,
        status: { kind: LineStatusKind.Suppressed, by: adjustment.id, reason: SuppressionReason.Adjustment },
      };
    }

    const outcome = valueOf(change.value, this.#context.resolve(adjustment.item));

    if (!outcome.ok) {
      return { value: undefined, status: failed(outcome) };
    }

    const result = changed(change.mode, value, outcome.value);

    return result === undefined ? { value: undefined, status: OUT_OF_RANGE } : { value: result };
  }

  /**
   * Applied when the predicate holds, inactive when it does not, conditional while it depends on the situation, and
   * applied after all when the roll chose that situation.
   */
  #gate({ modifier, summary }: ModifierSource): LineStatus {
    const { predicate } = modifier;
    const truth = truthOf(predicate, this.#context.facts);

    if (truth === Truth.True || predicate === undefined) {
      return { kind: LineStatusKind.Applied };
    }

    if (truth === Truth.False) {
      return { kind: LineStatusKind.Inactive, reason: InactiveReason.Predicate };
    }

    if (this.#situation.has(modifier.id)) {
      return { kind: LineStatusKind.Applied };
    }

    return {
      kind: LineStatusKind.Conditional,
      when: predicate,
      summary: summarisePredicate(predicate, this.#context.facts, summary),
      beatenBy: undefined,
    };
  }
}

/**
 * Whether an adjustment's predicate is known to hold, or depends on the situation and the roll chose it; one that
 * depends on the situation and was not chosen does not run.
 */
function holds({ id, predicate }: Adjustment, facts: PredicateFacts, situation: ReadonlySet<RuleId>): boolean {
  const truth = truthOf(predicate, facts);

  return truth === Truth.True || (truth === Truth.Unknown && situation.has(id));
}

/** What a collection reads besides the rules: the facts and formulas, and the rules a roll chose the situation of. */
export interface CollectContext extends RuleContext {
  readonly situation: ReadonlySet<RuleId>;
}

/**
 * Every modifier that reaches the statistic through its selector, its domains or `all`, as breakdown lines in id
 * order. Adjustments that reach it and hold run in priority order, then id order. Each line is then gated by its
 * predicate (Kleene: true applies, false is inactive, unknown is conditional), and the applied ones are stacked
 * and decide which conditional ones could never count. Adjustments that depend on the situation do not run, but
 * keep the lines they could change from being marked beaten. A modifier or adjustment in `situation` that depends
 * on it counts as holding.
 * A formula that fails to evaluate makes its line failed, never an exception.
 */
export function collectLines(
  definition: StatisticDefinition,
  rules: ModifierRules,
  { situation, ...context }: CollectContext,
): ReadonlyArray<BreakdownLine> {
  const reaching = rules.adjustments.filter((adjustment) => reaches(adjustment.targets, definition));

  const adjustments = reaching
    .filter((adjustment) => holds(adjustment, context.facts, situation))
    .toSorted(
      (left, right) => left.priority - right.priority || Number(left.id > right.id) - Number(left.id < right.id),
    );

  const pending = reaching.filter(
    (adjustment) => truthOf(adjustment.predicate, context.facts) === Truth.Unknown && !situation.has(adjustment.id),
  );

  const collection = new Collection(context, adjustments, situation);

  const lines = rules.modifiers
    .filter(({ modifier }) => reaches(modifier.targets, definition))
    .toSorted(
      (left, right) => Number(left.modifier.id > right.modifier.id) - Number(left.modifier.id < right.modifier.id),
    )
    .map((source) => collection.line(source));

  return stack(lines, pending);
}
