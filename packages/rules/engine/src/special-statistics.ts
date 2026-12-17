import { Truth } from '@pioneer/rules/predicate';
import { RuleElementKey, SpecialStatisticBase, SpecialStatisticType } from '@pioneer/rules/rule-elements';
import type { SpecialStatisticElement } from '@pioneer/rules/rule-elements';
import {
  ContentText,
  Domain,
  FormulaSource,
  RollOptionNamespace,
  RollOptionTail,
  Selector,
  StatisticDefinition,
  StatisticKind,
} from '@pioneer/rules/sdk';
import type { MagicTradition, Slug } from '@pioneer/rules/sdk';

import type { ModifierInputs, RuleInPlay } from './rule-in-play';
import { truthOf } from './rule-value';

type Special = RuleInPlay & { readonly element: SpecialStatisticElement };

const isSpecial = (rule: RuleInPlay): rule is Special => rule.element.key === RuleElementKey.SpecialStatistic;

/** What a statistic is taken from: the formulas of its check (a bonus) and of its DC. */
interface Basis {
  readonly check: FormulaSource;
  readonly dc: FormulaSource;
}

const CLASS_DC: Basis = {
  check: FormulaSource.parse('@stat.class-dc - 10'),
  dc: FormulaSource.parse('@stat.class-dc'),
};

const SPELL_ATTACK = 'spell-attack';
const SPELL_DC = 'spell-dc';

/** The best of each statistic the character's spellcasting entries derive, which `class-spell` stands for. */
function bestOf(entries: ReadonlyArray<Slug>): Basis | undefined {
  const best = (family: typeof SPELL_ATTACK | typeof SPELL_DC): FormulaSource =>
    FormulaSource.parse(`max(${entries.map((entry) => `@stat.${family}.${entry}`).join(', ')})`);

  return entries.length === 0 ? undefined : { check: best(SPELL_ATTACK), dc: best(SPELL_DC) };
}

function basisOf({ element }: Special, entries: ReadonlyArray<Slug>): Basis | undefined {
  return element.extends === SpecialStatisticBase.ClassSpell ? bestOf(entries) : CLASS_DC;
}

/** The check a special statistic is rolled as: its selector, and the groups a modifier can target to reach it too. */
interface SpecialCheck {
  readonly selector: Selector;
  readonly domains: ReadonlyArray<Domain>;
}

/** A name for a statistic its element gives no label to: the slug in words. */
function nameOf({ element }: Special): ContentText {
  return ContentText.parse(element.display?.label ?? element.slug.replaceAll('-', ' '));
}

function checkOf({ element }: Special): SpecialCheck {
  const check = Domain.parse('check');

  return element.type === SpecialStatisticType.Check
    ? { selector: Selector.parse(`${element.slug}-check`), domains: [check] }
    : { selector: Selector.parse(`${element.slug}-attack-roll`), domains: [check, Domain.parse('attack-roll')] };
}

/** The check and the DC `rule` gives, from `basis`. A class DC is 10 plus the bonus its check has. */
function definitionsOf(rule: Special, basis: Basis): ReadonlyArray<StatisticDefinition> {
  const { selector, domains } = checkOf(rule);
  const name = nameOf(rule);
  const slug = `statistic:special-${rule.element.slug}`;

  return [
    StatisticDefinition.parse({ slug, name, selector, domains, base: basis.check, kind: StatisticKind.Check }),
    StatisticDefinition.parse({
      slug: `${slug}-dc`,
      name: ContentText.parse(`${name} DC`),
      selector: Selector.parse(`${rule.element.slug}-dc`),
      domains: [],
      base: basis.dc,
      kind: StatisticKind.Dc,
    }),
  ];
}

/**
 * The statistics `SpecialStatistic` elements in play give the character, to be derived with the rest: a check and a
 * DC for each, from the statistic it extends, so a modifier or note on `<slug>-attack-roll` or `<slug>-dc` reaches
 * something. `class-spell` is the best of the spellcasting `entries`, and gives none when there are none. An element
 * whose predicate fails or depends on the situation gives none, and one slug is given once.
 */
export function specialStatistics(
  { rules, facts }: ModifierInputs,
  entries: ReadonlyArray<Slug> = [],
): ReadonlyArray<StatisticDefinition> {
  return givenIn({ rules, facts }).flatMap((rule) => {
    const basis = basisOf(rule, entries);

    return basis === undefined ? [] : definitionsOf(rule, basis);
  });
}

/** The `SpecialStatistic` elements whose predicate holds, the first of a slug only: what both lookups derive from. */
function givenIn({ rules, facts }: ModifierInputs): ReadonlyArray<Special> {
  const holding = rules.filter(
    (rule): rule is Special => isSpecial(rule) && truthOf(rule.element.predicate, facts) === Truth.True,
  );

  return holding.filter((rule, at) => holding.findIndex(({ element }) => element.slug === rule.element.slug) === at);
}

/** What a spell cast from an item is, as an `itemCasting` reads it: its traditions and the facts of the item and spell. */
export interface ItemSpell {
  readonly traditions: ReadonlyArray<MagicTradition>;
  /** The item's roll options without their `item:` (`category:scroll`). */
  readonly item: ReadonlyArray<string>;
  /** The spell's roll options without their `spell:` (`trait:air`). */
  readonly spell: ReadonlyArray<string>;
}

/** The special statistic an item spell is cast through: the selectors of its check and its DC, and its name. */
export interface ItemCasting {
  readonly name: ContentText;
  readonly check: Selector;
  readonly dc: Selector;
}

const ITEM = RollOptionNamespace.parse('item');
const SPELL = RollOptionNamespace.parse('spell');

const tails = (options: ReadonlyArray<string>): ReadonlyArray<RollOptionTail> =>
  options.map((option) => RollOptionTail.parse(option));

/**
 * The statistic the character casts `cast` through: the last of the statistics `specialStatistics` derives whose
 * `itemCasting` takes the spell (its tradition is among the spell's, and its predicate holds for the item and the
 * spell). None when no statistic does, and the item spell is cast as the entry that holds it is.
 */
export function itemCasting({ rules, facts }: ModifierInputs, cast: ItemSpell): ItemCasting | undefined {
  const spellFacts = facts.withNamespace(ITEM, tails(cast.item)).withNamespace(SPELL, tails(cast.spell));

  const taken = givenIn({ rules, facts }).filter(
    ({ element: { itemCasting: casting } }) =>
      casting !== undefined &&
      (casting.tradition === undefined || cast.traditions.includes(casting.tradition)) &&
      truthOf(casting.predicate, spellFacts) === Truth.True,
  );

  const rule = taken.at(-1);

  return rule === undefined
    ? undefined
    : { name: nameOf(rule), check: checkOf(rule).selector, dc: Selector.parse(`${rule.element.slug}-dc`) };
}
