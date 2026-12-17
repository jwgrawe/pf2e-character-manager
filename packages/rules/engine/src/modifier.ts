import { RuleElementKey, RulePriority } from '@pioneer/rules/rule-elements';
import type {
  AdjustMode,
  AdjustModifierElement,
  FlatModifierElement,
  ModifierTarget,
  ModifierValue,
  RuleSlug,
  RuleValue,
} from '@pioneer/rules/rule-elements';
import type { ContentText, Predicate } from '@pioneer/rules/sdk';

import type { Modifier, ModifierLabel } from './breakdown';
import { itemScopeOf, ruleIdOf } from './rule-in-play';
import type { ItemScope, RuleId, RuleInPlay } from './rule-in-play';

/** A modifier with what its value needs: the value as written and the item it is on. */
export interface ModifierSource {
  readonly modifier: Modifier;
  readonly value: ModifierValue;
  readonly item: ItemScope;
  /** The authored wording of when it applies, for a conditional line. */
  readonly summary: ContentText | undefined;
}

/** What an `AdjustModifier` does to each modifier it finds. */
type AdjustmentChange =
  { readonly suppress: true } | { readonly suppress: false; readonly mode: AdjustMode; readonly value: RuleValue };

/** An `AdjustModifier` in play. */
export interface Adjustment {
  readonly id: RuleId;
  readonly targets: ReadonlyArray<ModifierTarget>;
  /** Only modifiers with this slug; all of them on the statistic when undefined. */
  readonly slug: RuleSlug | undefined;
  readonly predicate: Predicate | undefined;
  readonly priority: RulePriority;
  readonly change: AdjustmentChange;
  readonly item: ItemScope;
}

/** The rule elements in play that bear on statistics' modifiers. */
export interface ModifierRules {
  readonly modifiers: ReadonlyArray<ModifierSource>;
  readonly adjustments: ReadonlyArray<Adjustment>;
}

/** Foundry's default rule element priority, for an element that sets none. */
export const DEFAULT_PRIORITY = RulePriority.parse(100);

export function labelOf(rule: RuleInPlay): ModifierLabel {
  const text = rule.element.display?.label;

  return text === undefined ? { entry: rule.origin.entry } : { text };
}

function modifierSource(
  rule: RuleInPlay,
  element: FlatModifierElement,
  targets: ReadonlyArray<ModifierTarget>,
): ModifierSource {
  return {
    modifier: {
      id: ruleIdOf(rule),
      slug: element.slug,
      label: labelOf(rule),
      type: element.type,
      targets,
      predicate: element.predicate,
      origin: rule.origin,
    },
    value: element.value,
    item: itemScopeOf(rule),
    summary: element.display?.summary,
  };
}

function changeOf(element: AdjustModifierElement): AdjustmentChange {
  const { mode, value } = element;

  return mode === undefined || value === undefined ? { suppress: true } : { suppress: false, mode, value };
}

function adjustment(rule: RuleInPlay, element: AdjustModifierElement): Adjustment {
  return {
    id: ruleIdOf(rule),
    targets: element.selectors,
    slug: element.slug,
    predicate: element.predicate,
    priority: element.priority ?? DEFAULT_PRIORITY,
    change: changeOf(element),
    item: itemScopeOf(rule),
  };
}

/** The modifiers (`FlatModifier`) and adjustments (`AdjustModifier`) among the rules; other elements are ignored. */
export function modifierRules(rules: ReadonlyArray<RuleInPlay>): ModifierRules {
  const modifiers: Array<ModifierSource> = [];
  const adjustments: Array<Adjustment> = [];

  for (const rule of rules) {
    const { element } = rule;

    if (element.key === RuleElementKey.FlatModifier) {
      // A pick still to make (or one `resolvedRules` has not resolved) reaches nothing.
      if (Array.isArray(element.selectors)) {
        modifiers.push(modifierSource(rule, element, element.selectors));
      }
    } else if (element.key === RuleElementKey.AdjustModifier) {
      adjustments.push(adjustment(rule, element));
    }
  }

  return { modifiers, adjustments };
}
