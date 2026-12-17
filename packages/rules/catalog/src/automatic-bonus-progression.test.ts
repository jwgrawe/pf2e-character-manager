import { describe, expect, test } from 'bun:test';

import { alterItem, deriveStatistics, StatisticInputsJson, variantRulesInPlay } from '@pioneer/rules/engine';
import type { AlterableItem, ItemNumbers, RuleInPlay, StatisticInputs, StatisticResult } from '@pioneer/rules/engine';
import { inPlay, wielded } from '@pioneer/rules/engine/testing';
import { FormulaValue } from '@pioneer/rules/formula';
import { PredicateFacts } from '@pioneer/rules/predicate';
import { ChoiceValue, ContentRegistry, NumericItemProperty, RuleElementKey } from '@pioneer/rules/rule-elements';
import { ContentPackBuilder } from '@pioneer/rules/rule-elements/testing';
import type { Origin } from '@pioneer/rules/sdk';
import {
  ContentId,
  contentId,
  ContentKind,
  EntrySlug,
  ModifierType,
  OriginHopKind,
  RollOption,
  RollOptionTail,
  Selector,
  SlotKey,
  VariantRuleId,
  VariantStructure,
} from '@pioneer/rules/sdk';
import { CORE_NAMESPACES } from '@pioneer/rules/sdk/testing';

import { core, coreRules } from './testing/core-rules';

const LEVEL_MAX = 20;

/** GM Core's skill potency: the levels at which each of the six picked skills reaches +1, then +2, then +3. */
const SKILL_PICKS: ReadonlyArray<{
  readonly flag: string;
  readonly skill: string;
  readonly levels: ReadonlyArray<number>;
}> = [
  { flag: 'skill-potency-a', skill: 'skill:acrobatics', levels: [3, 9, 17] },
  { flag: 'skill-potency-b', skill: 'skill:athletics', levels: [6, 13, 20] },
  { flag: 'skill-potency-c', skill: 'skill:stealth', levels: [13, 15] },
  { flag: 'skill-potency-d', skill: 'skill:arcana', levels: [15, 20] },
  { flag: 'skill-potency-e', skill: 'skill:crafting', levels: [17] },
  { flag: 'skill-potency-f', skill: 'skill:deception', levels: [20] },
];

/** GM Core's Automatic Bonus Progression table: the level each potency bonus starts at, +1 first. */
const POTENCY_LEVELS = {
  'strike:longsword': [2, 10, 16],
  ac: [5, 11, 18],
  perception: [7, 13, 19],
  'save:fortitude': [8, 14, 20],
  'save:reflex': [8, 14, 20],
  'save:will': [8, 14, 20],
} as const;

/** GM Core's devastating attacks: the level each extra weapon die starts at. */
const STRIKING_LEVELS: readonly [number, number, number] = [4, 12, 19];

const VARIANT = VariantRuleId.parse(
  contentId(coreRules.id, EntrySlug.parse('variant-rule:automatic-bonus-progression')),
);

/** The rule elements of Automatic Bonus Progression, in play as an enabled variant. */
function automaticBonus(): ReadonlyArray<RuleInPlay> {
  const registry = new ContentRegistry();
  registry.register(coreRules);
  const variant = registry.variantRule(VARIANT);

  if (variant === undefined) {
    throw new Error('The core pack has no Automatic Bonus Progression');
  }

  const picks = Object.fromEntries(
    variant.definition.rules.flatMap((rule, index) => {
      const picked =
        rule.key === RuleElementKey.ChoiceSet ? SKILL_PICKS.find(({ flag }) => flag === rule.flag) : undefined;

      return picked === undefined
        ? []
        : [[SlotKey.parse(`${VARIANT}:${index}`), ChoiceValue.parse(picked.skill.slice('skill:'.length))]];
    }),
  );

  return variantRulesInPlay([variant], picks);
}

const RULES = automaticBonus();

/** What the table gives at `level`, for a bonus that starts at `levels`. */
function bonusAt(level: number, levels: ReadonlyArray<number>): number {
  return levels.filter((start) => level >= start).length;
}

/** A character of `level` with every attribute and rank at 0 or untrained, wielding a longsword with no rune. */
function character(level: number): StatisticInputs {
  return StatisticInputsJson.parse({
    level,
    attributes: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
    ranks: {},
    dexterityCap: 0,
    ancestry: { hitPoints: 8, speed: 25 },
    class: { hitPoints: 10, keyAttribute: 'str' },
    weapons: [wielded({ slug: 'longsword', category: 'martial', traits: [] })],
  });
}

function factsAt(level: number): PredicateFacts {
  return new PredicateFacts([RollOption.parse(`self:level:${level}`)], CORE_NAMESPACES);
}

/** The total of `selector`; not a number when the statistic failed. */
function totalOf(results: ReadonlyMap<Selector, StatisticResult>, selector: string): number {
  const result = results.get(Selector.parse(selector));

  return result?.ok === true ? result.total : Number.NaN;
}

/** How far the variant moved `selector`'s total at `level`. */
function shiftAt(level: number, selector: string): number {
  const without = deriveStatistics(core, character(level), { rules: [], facts: factsAt(level) });
  const variant = deriveStatistics(core, character(level), { rules: RULES, facts: factsAt(level) });

  return totalOf(variant, selector) - totalOf(without, selector);
}

/** A potency line that applies, and where it comes from. */
interface PotencyLine {
  readonly origin: Origin;
}

/** The potency lines that apply to AC at `level`. */
function appliedAcPotency(level: number): ReadonlyArray<PotencyLine> {
  const ac = deriveStatistics(core, character(level), { rules: RULES, facts: factsAt(level) }).get(
    Selector.parse('ac'),
  );

  const lines = ac?.ok === true ? ac.lines : [];

  return lines
    .filter(({ modifier, status }) => modifier.type === ModifierType.Potency && status.kind === 'applied')
    .map(({ modifier }) => ({ origin: modifier.origin }));
}

const UNPICKED = ['skill:nature', 'skill:diplomacy', 'skill:lore'] as const;

const LEVELS = Array.from(Array.from({ length: LEVEL_MAX }).keys(), (index) => index + 1);

describe('Automatic Bonus Progression potency bonuses, levels 1 to 20', () => {
  test.each(LEVELS)('level %i adds the GM Core potency to attacks, AC, Perception and saves', (level) => {
    for (const [selector, levels] of Object.entries(POTENCY_LEVELS)) {
      expect({ selector, shift: shiftAt(level, selector) }).toStrictEqual({ selector, shift: bonusAt(level, levels) });
    }
  });

  test.each(LEVELS)('level %i adds the GM Core item bonus to the six picked skills only', (level) => {
    for (const { skill, levels } of SKILL_PICKS) {
      expect({ skill, shift: shiftAt(level, skill) }).toStrictEqual({ skill, shift: bonusAt(level, levels) });
    }

    for (const selector of UNPICKED) {
      expect({ selector, shift: shiftAt(level, selector) }).toStrictEqual({ selector, shift: 0 });
    }
  });

  test('a potency line names the variant as its origin', () => {
    const [line] = appliedAcPotency(5);

    expect(appliedAcPotency(5)).toHaveLength(1);
    expect(line?.origin.hops).toStrictEqual([{ kind: OriginHopKind.Variant, rule: ContentId.parse(VARIANT) }]);
  });
});

/** An item's numbers: each property with the grade or bonus it has. */
function held(...pairs: ReadonlyArray<readonly [NumericItemProperty, number]>): ItemNumbers {
  return new Map(pairs.map(([property, grade]) => [property, FormulaValue.parse(grade)]));
}

/** The numbers a weapon or armour of `type` has, altered by the variant at `level`. */
function altered(
  type: 'weapon' | 'armor',
  level: number,
  numbers: ItemNumbers,
): ReadonlyMap<NumericItemProperty, number> {
  const rollOptions = [`type:${type}`, 'equipped'].map((option) => RollOptionTail.parse(option));

  return alterItem(
    { rules: RULES, facts: factsAt(level) },
    { rollOptions, numbers, traits: [], damageType: undefined, materials: [], propertyRunes: [] },
  ).numbers;
}

const { Potency, Resilient, Striking, AcBonus } = NumericItemProperty;

/** The upgrade to +4 a mythic potency rune gives (ADR-0078). */
const MYTHIC_POTENCY = {
  key: 'ItemAlteration',
  items: { nodes: ['item:type:weapon'], roots: [0] },
  property: 'potency',
  mode: 'upgrade',
  value: 4,
};

/** An equipped weapon with the `numbers` its runes give. */
function weaponWith(...pairs: ReadonlyArray<readonly [NumericItemProperty, number]>): AlterableItem {
  const rollOptions = ['type:weapon', 'equipped'].map((option) => RollOptionTail.parse(option));

  return { rollOptions, numbers: held(...pairs), traits: [], damageType: undefined, materials: [], propertyRunes: [] };
}

/** The numbers of `item` once `rules` have altered it at `level`. */
function numbersOf(
  rules: ReadonlyArray<RuleInPlay>,
  level: number,
  item: AlterableItem,
): ReadonlyMap<NumericItemProperty, number> {
  return alterItem({ rules, facts: factsAt(level) }, item).numbers;
}

describe('Automatic Bonus Progression and item runes', () => {
  test.each(LEVELS)('level %i: potency runes stop counting on weapons and armour', (level) => {
    expect(altered('weapon', level, held([Potency, 3])).get(Potency)).toBe(0);
    expect(altered('armor', level, held([Potency, 3])).get(Potency)).toBe(0);
  });

  test('resilient runes stop counting on armour', () => {
    expect(altered('armor', 9, held([Resilient, 2])).get(Resilient)).toBe(0);
  });

  test.each(LEVELS)('level %i: a weapon rolls the devastating attack dice of its level, whatever its rune', (level) => {
    const expected = bonusAt(level, STRIKING_LEVELS);

    expect(altered('weapon', level, held()).get(Striking)).toBe(expected);
    expect(altered('weapon', level, held([Striking, 3])).get(Striking)).toBe(expected);
  });

  test.each(LEVELS)('level %i: the order of the rules leaves the dice as they were', (level) => {
    const item = weaponWith([Striking, 1]);
    const forwards = numbersOf(RULES, level, item).get(Striking);
    const backwards = numbersOf(RULES.toReversed(), level, item).get(Striking);

    expect(backwards).toBe(forwards);
  });

  test.each(LEVELS)('level %i: a mythic potency rune, applied before the variant, leaves no potency', (level) => {
    const mythic = inPlay(MYTHIC_POTENCY, 'mythic');

    expect(numbersOf([mythic, ...RULES], level, weaponWith([Potency, 3])).get(Potency)).toBe(0);
  });

  test("armour's own item bonus is left alone", () => {
    expect(altered('armor', 5, held([AcBonus, 2], [Potency, 1])).get(AcBonus)).toBe(2);
  });
});

describe('Automatic Bonus Progression picks the variant does not ask for', () => {
  test('a modifier that follows a flag no ChoiceSet declares applies to nothing', () => {
    const stray = {
      key: 'FlatModifier',
      selectors: { choice: 'no-such-flag', prefix: 'skill' },
      type: 'item',
      value: 1,
    };

    const pack = new ContentPackBuilder().withId('stray').withVariantRuleElements('stray-variant', [], [stray]);
    const registry = new ContentRegistry();
    registry.register(pack.build());

    const variant = registry.variantRule(VariantRuleId.parse(pack.idOf(ContentKind.VariantRule, 'stray-variant')));

    expect(variant === undefined ? undefined : variantRulesInPlay([variant], {})).toStrictEqual([]);
  });
});

describe('Automatic Bonus Progression apex increase', () => {
  test('declares the apex boost structure, which gives the 17th level attribute increase', () => {
    const registry = new ContentRegistry();
    registry.register(coreRules);

    expect(registry.variantRule(VARIANT)?.definition.structure).toStrictEqual([
      VariantStructure.ApexBoost,
      VariantStructure.ChoiceSlots,
    ]);
  });
});
