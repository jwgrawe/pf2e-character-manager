import { Truth } from '@pioneer/rules/predicate';
import { RuleElementKey } from '@pioneer/rules/rule-elements';
import type { DexterityCapElement } from '@pioneer/rules/rule-elements';
import { AttributeModifier } from '@pioneer/rules/sdk';
import type { ProficiencyBonusTable } from '@pioneer/rules/sdk';

import { proficiencyBonuses } from './proficiency-bonuses';
import { itemScopeOf } from './rule-in-play';
import type { ModifierInputs, RuleInPlay } from './rule-in-play';
import { truthOf, valueOf } from './rule-value';
import { resolverFor } from './statistic-inputs';
import type { StatisticInputs } from './statistic-inputs';

type Capping = RuleInPlay & { readonly element: DexterityCapElement };

const isCapping = (rule: RuleInPlay): rule is Capping => rule.element.key === RuleElementKey.DexterityCap;

/**
 * `inputs` with the Dexterity cap that `DexterityCap` elements in play give besides the worn armour's: the lowest of
 * them all (Player Core: the lowest cap applies). An element whose predicate fails or depends on the situation gives
 * none, as AC is no roll whose situation a player claims, and one whose formula has no value is ignored. Inputs with
 * no cap and no element come back as they were.
 */
export function withDexterityCaps(
  inputs: StatisticInputs,
  { rules, facts }: ModifierInputs,
  table: ProficiencyBonusTable,
): StatisticInputs {
  const capping = rules.filter(
    (rule): rule is Capping => isCapping(rule) && truthOf(rule.element.predicate, facts) === Truth.True,
  );

  if (capping.length === 0) {
    return inputs;
  }

  const proficiency = proficiencyBonuses(table, { rules, facts, level: inputs.level });

  const caps = capping.flatMap((rule) => {
    const resolve = resolverFor({ inputs, proficiency }, (): undefined => undefined, { item: itemScopeOf(rule) });
    const outcome = valueOf(rule.element.value, resolve);
    const cap = outcome.ok ? AttributeModifier.safeParse(outcome.value) : undefined;

    return cap?.success === true ? [cap.data] : [];
  });

  if (caps.length === 0) {
    return inputs;
  }

  const lowest = AttributeModifier.parse(Math.min(...caps, inputs.dexterityCap ?? Number.POSITIVE_INFINITY));

  return { ...inputs, dexterityCap: lowest };
}
