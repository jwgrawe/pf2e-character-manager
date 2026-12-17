import { Truth } from '@pioneer/rules/predicate';
import { MartialKind, RuleElementKey } from '@pioneer/rules/rule-elements';
import type { MartialProficiencyElement } from '@pioneer/rules/rule-elements';
import { RollOptionNamespace, Selector } from '@pioneer/rules/sdk';
import type { RollOptionTail } from '@pioneer/rules/sdk';

import type { ModifierInputs } from './rule-in-play';
import { truthOf } from './rule-value';

/** Where a `MartialProficiency`'s `definition` reads a weapon's roll options: `item:category:martial`. */
const ITEM = RollOptionNamespace.parse('item');

/** The `MartialProficiency` elements in play that rate attacks (Foundry's default kind) and whose own predicate holds. */
export function attackProficienciesInPlay({ rules, facts }: ModifierInputs): ReadonlyArray<MartialProficiencyElement> {
  return rules.flatMap(({ element }) =>
    element.key === RuleElementKey.MartialProficiency &&
    (element.kind ?? MartialKind.Attack) === MartialKind.Attack &&
    truthOf(element.predicate, facts) === Truth.True
      ? [element]
      : [],
  );
}

/** The selector a `MartialProficiency` takes its rank from and a weapon it covers reads: `attack:<slug>`. */
export function martialSelector({ slug }: MartialProficiencyElement): Selector {
  return Selector.parse(`attack:${slug}`);
}

/**
 * The selectors of the `MartialProficiency` elements in play whose `definition` the weapon's roll options satisfy, which
 * its Strike reads its rank from along with its category's.
 */
export function martialSelectorsOf(
  inputs: ModifierInputs,
  rollOptions: ReadonlyArray<RollOptionTail>,
): ReadonlyArray<Selector> {
  const facts = inputs.facts.withNamespace(ITEM, rollOptions);

  return attackProficienciesInPlay(inputs)
    .filter((element) => truthOf(element.definition, facts) === Truth.True)
    .map((element) => martialSelector(element));
}
