import { RuleElementKey } from '@pioneer/rules/rule-elements';
import type { ChoiceValue, ContentRegistry, RuleElement, VariantRuleEntry } from '@pioneer/rules/rule-elements';
import { ContentId, OriginHopKind, RuleIndex, Selector, SlotKey } from '@pioneer/rules/sdk';

import type { StatisticContent } from './derive-statistics';
import type { RuleInPlay } from './rule-in-play';

/**
 * What a derivation reads from the registry: every statistic, in registration order so a later pack's definition of
 * a selector replaces an earlier one, and the proficiency bonus table. Undefined until a pack defines the table
 * (the core rules pack does), since `@prof` has nothing to read without it.
 */
export function statisticContent(registry: ContentRegistry): StatisticContent | undefined {
  const proficiencyBonus = registry.proficiencyBonus();

  if (proficiencyBonus === undefined) {
    return undefined;
  }

  return { definitions: registry.statistics().map(({ definition }) => definition), proficiencyBonus };
}

/**
 * The picks a character made, by slot: a variant's `ChoiceSet` at rule `index` is picked in the slot `<variant id>:<index>`.
 */
export type VariantPicks = Readonly<Record<SlotKey, ChoiceValue>>;

/**
 * `element` with the statistic its `ChoiceSet` pick names, when it is a `FlatModifier` that follows one: the skill a
 * player chose for Automatic Bonus Progression's skill potency. Undefined while the pick is to make or names no selector.
 */
function pickedElement(
  element: RuleElement,
  rules: ReadonlyArray<RuleElement>,
  { variant, picks }: { readonly variant: ContentId; readonly picks: VariantPicks },
): RuleElement | undefined {
  if (element.key !== RuleElementKey.FlatModifier || Array.isArray(element.selectors)) {
    return element;
  }

  const { choice, prefix } = element.selectors;
  const set = rules.findIndex((rule) => rule.key === RuleElementKey.ChoiceSet && rule.flag === choice);
  const slot = SlotKey.safeParse(`${variant}:${set}`);
  const pick = slot.success ? picks[slot.data] : undefined;
  const selector = pick === undefined ? undefined : Selector.safeParse(`${prefix}:${pick}`);

  return selector?.success === true ? { ...element, selectors: [selector.data] } : undefined;
}

/**
 * The rule elements of the variant rules enabled for a character, in play with a `variant` origin hop naming the
 * variant, so every line they explain cites it and its sources. A modifier that follows the player's pick (Automatic
 * Bonus Progression's skills) reaches the statistic `picks` name, and nothing while the pick is to make.
 */
export function variantRulesInPlay(
  variants: ReadonlyArray<VariantRuleEntry>,
  picks: VariantPicks = {},
): ReadonlyArray<RuleInPlay> {
  return variants.flatMap(({ id, definition }) => {
    const entry = ContentId.parse(id);
    const origin = { hops: [{ kind: OriginHopKind.Variant, rule: entry }], entry, sources: definition.sources };

    return definition.rules.flatMap((rule, index): Array<RuleInPlay> => {
      const element = pickedElement(rule, definition.rules, { variant: entry, picks });

      return element === undefined ? [] : [{ element, origin, rule: RuleIndex.parse(index) }];
    });
  });
}
