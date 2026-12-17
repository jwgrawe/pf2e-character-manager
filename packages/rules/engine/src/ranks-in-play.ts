import { Truth } from '@pioneer/rules/predicate';
import { RaisedRank, RuleElementKey } from '@pioneer/rules/rule-elements';
import type { MartialProficiencyElement, RuleElement } from '@pioneer/rules/rule-elements';
import { Proficiency, Selector } from '@pioneer/rules/sdk';

import { attackProficienciesInPlay, martialSelector } from './martial-proficiencies';
import type { ModifierInputs } from './rule-in-play';
import { truthOf } from './rule-value';
import type { StatisticInputs } from './statistic-inputs';

const RANK_ORDER: ReadonlyArray<Proficiency> = Object.values(Proficiency);

function higher(left: Proficiency | undefined, right: Proficiency): Proficiency {
  return left === undefined || RANK_ORDER.indexOf(right) > RANK_ORDER.indexOf(left) ? right : left;
}

/**
 * The selector every spell attack and spell DC reads its rank from: one rank for all of a character's spellcasting, as
 * Player Core words it and Foundry keeps it (ADR-0040).
 */
export const SPELLCASTING = Selector.parse('spellcasting');

/** A raise an element makes, if it makes one. */
interface Raise {
  readonly selector: Selector;
  readonly rank: Proficiency;
}

/** A `Proficiency` element raises its selector; a `SpellcastingEntry` makes the character trained in spellcasting. */
function raiseOf(element: RuleElement): Raise | undefined {
  if (element.key === RuleElementKey.Proficiency) {
    // A selector still waiting on its pick raises nothing (ADR-0053); `resolvedRules` replaces the ones with a pick.
    const selector = Selector.safeParse(element.selector);

    if (!selector.success) {
      return undefined;
    }

    return { selector: selector.data, rank: element.rank };
  }

  if (element.key === RuleElementKey.SpellcastingEntry) {
    return { selector: SPELLCASTING, rank: Proficiency.Trained };
  }

  return undefined;
}

/** The rank a `MartialProficiency` with no `sameAs` gives: its `value`, trained when it has none; a formula gives none. */
function ownRank({ value = Proficiency.Trained }: MartialProficiencyElement): Proficiency | undefined {
  const named = RaisedRank.safeParse(value);

  return named.success ? named.data : undefined;
}

/**
 * The rank a `MartialProficiency` gives its weapons: its `sameAs` category's rank as the others left it, held to
 * `maxRank`, or its `value` (trained when it has none). A `value` that is a formula raises nothing.
 */
function martialRank(
  element: MartialProficiencyElement,
  ranks: ReadonlyMap<Selector, Proficiency>,
): Proficiency | undefined {
  const { sameAs, maxRank } = element;
  const rank = sameAs === undefined ? ownRank(element) : ranks.get(Selector.parse(`attack:${sameAs}`));

  if (rank === undefined || maxRank === undefined) {
    return rank;
  }

  return RANK_ORDER.indexOf(rank) > RANK_ORDER.indexOf(maxRank) ? maxRank : rank;
}

/**
 * The rank each selector reaches through the elements in play (rules-engine.md, step 4): the highest of those whose
 * predicate holds, so a class's starting rank and a feature's later raise compete and the raise wins. A `Proficiency`
 * element raises its selector, and a `SpellcastingEntry` makes the character trained in `spellcasting`
 * (ADR-0040). A `MartialProficiency` takes its own rank on `attack:<slug>` once the rest are known. One that depends on the
 * situation raises nothing on the sheet. The ranks `StatisticInputs` takes.
 */
export function ranksInPlay(inputs: ModifierInputs): ReadonlyMap<Selector, Proficiency> {
  const { rules, facts } = inputs;
  const ranks = new Map<Selector, Proficiency>();

  for (const { element } of rules) {
    const raise = raiseOf(element);

    if (raise !== undefined && truthOf(element.predicate, facts) === Truth.True) {
      ranks.set(raise.selector, higher(ranks.get(raise.selector), raise.rank));
    }
  }

  for (const element of attackProficienciesInPlay(inputs)) {
    const rank = martialRank(element, ranks);
    const selector = martialSelector(element);

    if (rank !== undefined) {
      ranks.set(selector, higher(ranks.get(selector), rank));
    }
  }

  return ranks;
}

/**
 * `inputs` with every rank the elements in play raise beyond what `inputs` already holds (`ranksInPlay`): an invested
 * item or an effect whose `Proficiency` element makes the character trained in Deception while it holds, or an armour
 * proficiency a condition grants. The higher of the two ranks wins for each selector, so a build's own ranks (which
 * `inputs` carries, skill increases included) are never lowered, and an element whose predicate depends on the
 * situation raises nothing. Inputs no element raises come back as they were.
 */
export function withRanksInPlay(inputs: StatisticInputs, modifiers: ModifierInputs): StatisticInputs {
  const raised = ranksInPlay(modifiers);
  let ranks: Map<Selector, Proficiency> | undefined;

  for (const [selector, rank] of raised) {
    const held = inputs.ranks.get(selector);

    if (higher(held, rank) !== held) {
      ranks ??= new Map(inputs.ranks);
      ranks.set(selector, rank);
    }
  }

  return ranks === undefined ? inputs : { ...inputs, ranks };
}
