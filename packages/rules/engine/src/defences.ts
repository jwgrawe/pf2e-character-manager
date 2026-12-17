import type { ResolveReference } from '@pioneer/rules/formula';
import { summarisePredicate, Truth } from '@pioneer/rules/predicate';
import { ModifierTarget, RuleElementKey } from '@pioneer/rules/rule-elements';
import type {
  CriticalHitCheckElement,
  ImmunityElement,
  PersistentFlatCheckElement,
  ResistanceElement,
  WeaknessElement,
} from '@pioneer/rules/rule-elements';
import { parentOptions } from '@pioneer/rules/sdk';
import type { DamageAdjustmentSubject, ProficiencyBonusTable } from '@pioneer/rules/sdk';

import { battleFormInPlay } from './battle-form';
import { formDefences } from './battle-form-defences';
import { amountOf, DefenceStatusKind, failed, NONE } from './defence-lines';
import type {
  AdjustmentLine,
  CriticalHitCheckLine,
  Defences,
  DefenceStatus,
  ImmunityLine,
  PersistentFlatCheckLine,
  Valued,
} from './defence-lines';
import type { StatisticContent } from './derive-statistics';
import { labelOf } from './modifier';
import { proficiencyBonuses } from './proficiency-bonuses';
import { itemScopeOf, NO_MODIFIERS, ruleIdOf } from './rule-in-play';
import type { ItemScope, ModifierInputs, RuleInPlay } from './rule-in-play';
import { truthOf, valueOf } from './rule-value';
import type { RuleContext } from './rule-value';
import { resolverFor } from './statistic-inputs';
import type { StatisticInputs } from './statistic-inputs';

export { DefenceStatusKind } from './defence-lines';

export type {
  AdjustmentLine,
  CriticalHitCheckLine,
  Defences,
  DefenceStatus,
  ImmunityLine,
  PersistentFlatCheckLine,
} from './defence-lines';

/** How a predicate gates a defence: dropped when false, applied when true, conditional when unknown. */
function gate(rule: RuleInPlay, context: RuleContext): DefenceStatus | undefined {
  const { predicate, display } = rule.element;
  const parent = parentOptions(rule.origin);
  const facts = parent.length === 0 ? context.facts : context.facts.plus(parent);
  const truth = truthOf(predicate, facts);

  if (truth === Truth.False) {
    return undefined;
  }

  if (truth === Truth.True || predicate === undefined) {
    return { kind: DefenceStatusKind.Applied };
  }

  return {
    kind: DefenceStatusKind.Conditional,
    when: predicate,
    summary: summarisePredicate(predicate, facts, display?.summary),
  };
}

function valued(
  rule: RuleInPlay,
  element: WeaknessElement | ResistanceElement,
  context: RuleContext,
): Valued | undefined {
  const status = gate(rule, context);

  if (status === undefined) {
    return undefined;
  }

  const outcome = valueOf(element.value, context.resolve(itemScopeOf(rule)));

  if (!outcome.ok) {
    return { value: undefined, status: failed(status, outcome.error, outcome.position) };
  }

  return amountOf(outcome.value, status);
}

/** Lines in type order, then id order, so the result never depends on the order of the rules. */
function inOrder<Line extends ImmunityLine | AdjustmentLine>(lines: ReadonlyArray<Line>): ReadonlyArray<Line> {
  return lines.toSorted((left, right) => {
    const type = Number(left.type > right.type) - Number(left.type < right.type);

    return type === 0 ? Number(left.id > right.id) - Number(left.id < right.id) : type;
  });
}

/**
 * Per type or group, the highest applied line counts and the other applied ones are superseded by it; ties go to
 * the lowest id, as the lines are in id order. Conditional and failed lines are kept as they are, since a
 * conditional one may beat it when it applies.
 */
function highestPerType(lines: ReadonlyArray<AdjustmentLine>): ReadonlyArray<AdjustmentLine> {
  const winners = new Map<DamageAdjustmentSubject, AdjustmentLine>();

  for (const line of lines) {
    const best = winners.get(line.type);
    const { value } = line;

    if (line.status.kind === DefenceStatusKind.Applied && value !== undefined && (best?.value ?? 0) < value) {
      winners.set(line.type, line);
    }
  }

  return lines.map((line) => {
    const winner = winners.get(line.type);

    if (line.status.kind !== DefenceStatusKind.Applied || winner === undefined || winner === line) {
      return line;
    }

    return { ...line, status: { kind: DefenceStatusKind.Superseded, by: winner.id } };
  });
}

/** The lines one `Immunity` element gives: one per type it names, a repeated type once. */
function immunityLines(rule: RuleInPlay, element: ImmunityElement, context: RuleContext): ReadonlyArray<ImmunityLine> {
  const status = gate(rule, context);

  if (status === undefined) {
    return [];
  }

  const id = ruleIdOf(rule);
  const label = labelOf(rule);

  return [...new Set(element.type)].map((type) => ({ id, label, origin: rule.origin, type, status }));
}

/** The lines one `Weakness` or `Resistance` element gives: one per type or group it names, a repeated one once. */
function adjustmentLines(
  rule: RuleInPlay,
  element: WeaknessElement | ResistanceElement,
  context: RuleContext,
): ReadonlyArray<AdjustmentLine> {
  const result = valued(rule, element, context);

  if (result === undefined) {
    return [];
  }

  const id = ruleIdOf(rule);
  const label = labelOf(rule);
  const exceptions = element.exceptions ?? NONE;
  const { value, status } = result;

  return [...new Set(element.type)].map((type) => ({
    id,
    label,
    origin: rule.origin,
    type,
    value,
    exceptions,
    status,
  }));
}

const AC = ModifierTarget.parse('ac');

/** The line one `CriticalHitCheck` element gives, when it reaches AC and its predicate does not fail. */
function criticalHitCheckLine(
  rule: RuleInPlay,
  element: CriticalHitCheckElement,
  context: RuleContext,
): CriticalHitCheckLine | undefined {
  const status = element.selectors.includes(AC) ? gate(rule, context) : undefined;

  return status === undefined
    ? undefined
    : { id: ruleIdOf(rule), label: labelOf(rule), origin: rule.origin, dc: element.dc, status };
}

/** The flat checks of the `CriticalHitCheck` elements in play, in id order. */
function criticalHitChecksOf(
  rules: ReadonlyArray<RuleInPlay>,
  context: RuleContext,
): ReadonlyArray<CriticalHitCheckLine> {
  const lines = rules.flatMap((rule) => {
    const { element } = rule;

    const line =
      element.key === RuleElementKey.CriticalHitCheck ? criticalHitCheckLine(rule, element, context) : undefined;

    return line === undefined ? [] : [line];
  });

  return lines.toSorted((left, right) => Number(left.id > right.id) - Number(left.id < right.id));
}

/** The line one `PersistentFlatCheck` element gives, unless its predicate fails. */
function persistentFlatCheckLine(
  rule: RuleInPlay,
  element: PersistentFlatCheckElement,
  context: RuleContext,
): PersistentFlatCheckLine | undefined {
  const status = gate(rule, context);

  return status === undefined
    ? undefined
    : {
        id: ruleIdOf(rule),
        label: labelOf(rule),
        origin: rule.origin,
        damageTypes: element.damageTypes,
        dc: element.dc,
        assistedDc: element.assistedDc,
        status,
      };
}

/** The persistent damage flat checks of the `PersistentFlatCheck` elements in play, in id order. */
function persistentFlatChecksOf(
  rules: ReadonlyArray<RuleInPlay>,
  context: RuleContext,
): ReadonlyArray<PersistentFlatCheckLine> {
  const lines = rules.flatMap((rule) => {
    const { element } = rule;

    const line =
      element.key === RuleElementKey.PersistentFlatCheck ? persistentFlatCheckLine(rule, element, context) : undefined;

    return line === undefined ? [] : [line];
  });

  return lines.toSorted((left, right) => Number(left.id > right.id) - Number(left.id < right.id));
}

/** What defence formulas read: the character's inputs and the item's level, never other statistics. */
function defenceContext(
  proficiencyBonus: ProficiencyBonusTable,
  inputs: StatisticInputs,
  modifiers: ModifierInputs,
): RuleContext {
  const { rules, facts } = modifiers;
  const values = { inputs, proficiency: proficiencyBonuses(proficiencyBonus, { rules, facts, level: inputs.level }) };

  return {
    facts,
    resolve: (item: ItemScope): ResolveReference => resolverFor(values, (): undefined => undefined, { item }),
  };
}

/**
 * Turns the `Immunity`, `Weakness` and `Resistance` elements in play into the character's defences (rules-engine.md,
 * "Defences"). A predicate that holds applies a defence, one that fails drops it, and one that depends on the
 * situation makes it conditional. Weaknesses and resistances do not stack: per type or group the highest applied one
 * counts and the rest are superseded. Their value formulas read the character's inputs and the level of the item they
 * are on, not other statistics, as a `Change`'s do; a value of 0 or less comes to nothing and is left out. A battle
 * form in force adds its own immunities, weaknesses and resistances, with the form as origin. Never throws, and the
 * result does not depend on the order of the rules.
 */
export function deriveDefences(
  { proficiencyBonus }: StatisticContent,
  inputs: StatisticInputs,
  modifiers: ModifierInputs = NO_MODIFIERS,
): Defences {
  const context = defenceContext(proficiencyBonus, inputs, modifiers);
  const own = formDefences(battleFormInPlay(modifiers), context);
  const immunities: Array<ImmunityLine> = [...own.immunities];
  const weaknesses: Array<AdjustmentLine> = [...own.weaknesses];
  const resistances: Array<AdjustmentLine> = [...own.resistances];

  for (const rule of modifiers.rules) {
    const { element } = rule;

    if (element.key === RuleElementKey.Immunity) {
      immunities.push(...immunityLines(rule, element, context));
    } else if (element.key === RuleElementKey.Weakness) {
      weaknesses.push(...adjustmentLines(rule, element, context));
    } else if (element.key === RuleElementKey.Resistance) {
      resistances.push(...adjustmentLines(rule, element, context));
    }
  }

  return {
    immunities: inOrder(immunities),
    weaknesses: highestPerType(inOrder(weaknesses)),
    resistances: highestPerType(inOrder(resistances)),
    criticalHitChecks: criticalHitChecksOf(modifiers.rules, context),
    persistentFlatChecks: persistentFlatChecksOf(modifiers.rules, context),
  };
}
