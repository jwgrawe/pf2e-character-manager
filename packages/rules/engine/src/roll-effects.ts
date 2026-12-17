import { summarisePredicate, Truth } from '@pioneer/rules/predicate';
import type { PredicateFacts, PredicateSummary } from '@pioneer/rules/predicate';
import { AdjustedCheck, RuleElementKey, SubstituteEffect } from '@pioneer/rules/rule-elements';
import type {
  AdjustDegreeOfSuccessElement,
  ModifierTarget,
  RollKept,
  SubstituteRollElement,
} from '@pioneer/rules/rule-elements';
import { Domain } from '@pioneer/rules/sdk';
import type { ContentId, ContentText, Predicate, StatisticDefinition } from '@pioneer/rules/sdk';

import type { ModifierLabel } from './breakdown';
import { reaches } from './collect';
import { labelOf } from './modifier';
import { ruleIdOf } from './rule-in-play';
import type { RuleId, RuleInPlay } from './rule-in-play';
import { truthOf } from './rule-value';
import type { StatisticResult } from './statistic-result';

const SKILL_CHECK = Domain.parse('skill-check');
const SAVING_THROW = Domain.parse('saving-throw');

/** The domain each kind of check an `AdjustDegreeOfSuccess` can be limited to belongs to. */
const CHECK_DOMAINS: Readonly<Record<AdjustedCheck, Domain>> = {
  [AdjustedCheck.Skill]: SKILL_CHECK,
  [AdjustedCheck.Save]: SAVING_THROW,
};

/** How a roll effect bears on a roll: it does, or it would if the situation said so (`summary` words when). */
export const RollEffectStatusKind = { Applied: 'applied', Conditional: 'conditional' } as const;

export type RollEffectStatus =
  | { readonly kind: typeof RollEffectStatusKind.Applied }
  | {
      readonly kind: typeof RollEffectStatusKind.Conditional;
      readonly when: Predicate;
      readonly summary: PredicateSummary | undefined;
    };

/** A `RollTwice` that reaches a statistic: fortune keeps the higher roll, misfortune the lower. */
export interface RollTwiceLine {
  readonly id: RuleId;
  readonly label: ModifierLabel;
  readonly keep: RollKept;
  readonly status: RollEffectStatus;
  readonly endsAfterRoll: boolean;
  readonly entry: ContentId;
}

/** How an `AdjustDegreeOfSuccess` moves the degrees it names. */
export type DegreeAdjustment = AdjustDegreeOfSuccessElement['adjustment'];

/** An `AdjustDegreeOfSuccess` that reaches a statistic. */
export interface DegreeAdjustmentLine {
  readonly id: RuleId;
  readonly label: ModifierLabel;
  readonly adjustment: DegreeAdjustment;
  readonly status: RollEffectStatus;
  readonly endsAfterRoll: boolean;
  readonly entry: ContentId;
}

/** A `SubstituteRoll` that reaches a statistic: the check counts the die as `value`. */
export interface SubstituteRollLine {
  readonly id: RuleId;
  readonly label: ModifierLabel;
  readonly slug: SubstituteRollElement['slug'];
  readonly value: SubstituteRollElement['value'];
  readonly status: RollEffectStatus;
  /** Applies on its own, with no choice offered. */
  readonly required: boolean;
  /** Whether it counts as fortune or as misfortune. */
  readonly effectType: SubstituteEffect;
  readonly endsAfterRoll: boolean;
  readonly entry: ContentId;
}

/**
 * What changes how a check rolls, beyond its modifier: the fortune and misfortune that reach it, the shifts to its
 * degree of success and the results that stand in for its die. Each is in id order; an effect whose predicate is
 * known to fail is left out.
 */
export interface RollEffects {
  readonly rollTwice: ReadonlyArray<RollTwiceLine>;
  readonly degreeAdjustments: ReadonlyArray<DegreeAdjustmentLine>;
  readonly substitutions: ReadonlyArray<SubstituteRollLine>;
}

/** A `RollTwice`, `AdjustDegreeOfSuccess` or `SubstituteRoll` in play, before it is matched to a statistic. */
interface RollEffectSource {
  readonly id: RuleId;
  readonly entry: ContentId;
  readonly endsAfterRoll: boolean;
  readonly label: ModifierLabel;
  readonly targets: ReadonlyArray<ModifierTarget>;
  readonly predicate: Predicate | undefined;
  readonly summary: ContentText | undefined;
}

interface RollTwiceSource extends RollEffectSource {
  readonly keep: RollKept;
}

interface DegreeSource extends RollEffectSource {
  readonly adjustment: DegreeAdjustment;
  readonly checkType: AdjustedCheck | undefined;
}

interface SubstituteSource extends RollEffectSource {
  readonly slug: SubstituteRollElement['slug'];
  readonly value: SubstituteRollElement['value'];
  readonly required: boolean;
  readonly effectType: SubstituteEffect;
}

/** The `RollTwice`, `AdjustDegreeOfSuccess` and `SubstituteRoll` elements in play. */
export interface RollEffectsInPlay {
  readonly rollTwice: ReadonlyArray<RollTwiceSource>;
  readonly degree: ReadonlyArray<DegreeSource>;
  readonly substitutions: ReadonlyArray<SubstituteSource>;
}

/** The fortune, misfortune, degree adjustments and substituted rolls among the rules; other elements are ignored. */
export function rollEffectsInPlay(rules: ReadonlyArray<RuleInPlay>): RollEffectsInPlay {
  const rollTwice: Array<RollTwiceSource> = [];
  const degree: Array<DegreeSource> = [];
  const substitutions: Array<SubstituteSource> = [];

  for (const rule of rules) {
    const { element } = rule;

    const common = {
      id: ruleIdOf(rule),
      label: labelOf(rule),
      entry: rule.origin.entry,
    };

    if (element.key === RuleElementKey.RollTwice) {
      rollTwice.push({
        ...common,
        targets: element.selectors,
        predicate: element.predicate,
        summary: element.display?.summary,
        keep: element.keep,
        endsAfterRoll: element.endsAfterRoll === true,
      });
    } else if (element.key === RuleElementKey.AdjustDegreeOfSuccess) {
      degree.push({
        ...common,
        targets: element.selectors,
        predicate: element.predicate,
        summary: element.display?.summary,
        adjustment: element.adjustment,
        checkType: element.checkType,
        endsAfterRoll: element.endsAfterRoll === true,
      });
    } else if (element.key === RuleElementKey.SubstituteRoll) {
      substitutions.push({
        ...common,
        targets: element.selectors,
        predicate: element.predicate,
        summary: element.display?.summary,
        slug: element.slug,
        value: element.value,
        required: element.required === true,
        effectType: element.effectType ?? SubstituteEffect.Fortune,
        endsAfterRoll: element.endsAfterRoll === true,
      });
    }
  }

  return { rollTwice, degree, substitutions };
}

/** Applied when the predicate holds, conditional while it depends on the situation, and nothing when it fails. */
function statusOf(
  { id, predicate, summary }: RollEffectSource,
  facts: PredicateFacts,
  situation: ReadonlySet<RuleId>,
): RollEffectStatus | undefined {
  const truth = truthOf(predicate, facts);

  if (predicate === undefined || truth === Truth.True || (truth === Truth.Unknown && situation.has(id))) {
    return { kind: RollEffectStatusKind.Applied };
  }

  if (truth === Truth.False) {
    return undefined;
  }

  return {
    kind: RollEffectStatusKind.Conditional,
    when: predicate,
    summary: summarisePredicate(predicate, facts, summary),
  };
}

function ofCheckType(source: DegreeSource, definition: StatisticDefinition): boolean {
  return source.checkType === undefined || definition.domains.includes(CHECK_DOMAINS[source.checkType]);
}

/** What a roll effect line has whatever it does: where it comes from, whether it holds and whether the roll spends it. */
interface LineBase {
  readonly id: RuleId;
  readonly label: ModifierLabel;
  readonly status: RollEffectStatus;
  readonly endsAfterRoll: boolean;
  readonly entry: ContentId;
}

function lineBase({ id, label, endsAfterRoll, entry }: RollEffectSource, status: RollEffectStatus): LineBase {
  return { id, label, status, endsAfterRoll, entry };
}

/** The lines of the sources that reach the statistic and are not known to fail, in id order, each built by `build`. */
function linesOf<Source extends RollEffectSource, Line>(
  sources: ReadonlyArray<Source>,
  context: { readonly facts: PredicateFacts; readonly situation: ReadonlySet<RuleId> },
  build: (source: Source, status: RollEffectStatus) => Line,
): ReadonlyArray<Line> {
  return sources
    .toSorted((left, right) => Number(left.id > right.id) - Number(left.id < right.id))
    .flatMap((source) => {
      const status = statusOf(source, context.facts, context.situation);

      return status === undefined ? [] : [build(source, status)];
    });
}

/**
 * The fortune, misfortune, degree adjustments and substituted rolls that reach the statistic through its selector, its
 * domains or `all`, each applied or conditional on its predicate; one limited to skill checks or saves reaches only those.
 */
export function collectRollEffects(
  definition: StatisticDefinition,
  { rollTwice, degree, substitutions }: RollEffectsInPlay,
  context: { readonly facts: PredicateFacts; readonly situation: ReadonlySet<RuleId> },
): RollEffects {
  const reached = <Source extends RollEffectSource>(sources: ReadonlyArray<Source>): ReadonlyArray<Source> =>
    sources.filter(({ targets }) => reaches(targets, definition));

  return {
    rollTwice: linesOf(reached(rollTwice), context, (source, status) => ({
      ...lineBase(source, status),
      keep: source.keep,
    })),
    degreeAdjustments: linesOf(
      reached(degree).filter((source) => ofCheckType(source, definition)),
      context,
      (source, status) => ({ ...lineBase(source, status), adjustment: source.adjustment }),
    ),
    substitutions: linesOf(reached(substitutions), context, (source, status) => ({
      ...lineBase(source, status),
      slug: source.slug,
      value: source.value,
      required: source.required,
      effectType: source.effectType,
    })),
  };
}

/**
 * The substitution a roll makes with no choice offered: the required lines that apply. Fortune ones count the die as
 * the highest of their values, misfortune ones as the lowest; with both present they cancel and the die stands.
 */
export function requiredSubstitution(effects: RollEffects): SubstituteRollLine | undefined {
  const applied = effects.substitutions.filter(
    ({ required, status }) => required && status.kind === RollEffectStatusKind.Applied,
  );

  const fortune = applied
    .filter(({ effectType }) => effectType === SubstituteEffect.Fortune)
    .toSorted((left, right) => right.value - left.value);

  const misfortune = applied
    .filter(({ effectType }) => effectType === SubstituteEffect.Misfortune)
    .toSorted((left, right) => left.value - right.value);

  return fortune.length > 0 && misfortune.length > 0 ? undefined : (fortune[0] ?? misfortune[0]);
}

/**
 * The entries whose effect the roll spends: the one behind the required substitution the roll made, when its rule
 * ends after the roll. Roll effects the roll only shows, not applies, keep their effect.
 */
export function rollEffectsSpent(effects: RollEffects): ReadonlySet<ContentId> {
  const used = requiredSubstitution(effects);

  return new Set(used?.endsAfterRoll === true ? [used.entry] : []);
}

/** The result with the roll effects that reach it; a result with none, or that failed, is returned as it is. */
export function applyRollEffects(result: StatisticResult, effects: RollEffects): StatisticResult {
  if (
    !result.ok ||
    (effects.rollTwice.length === 0 && effects.degreeAdjustments.length === 0 && effects.substitutions.length === 0)
  ) {
    return result;
  }

  return { ...result, rollEffects: effects };
}
