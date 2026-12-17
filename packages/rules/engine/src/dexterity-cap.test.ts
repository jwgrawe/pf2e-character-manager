import { describe, expect, test } from 'bun:test';

import { PredicateFacts } from '@pioneer/rules/predicate';
import { RollOption, Selector, StatisticDefinition, StatisticKind } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES, PLAYER_CORE_PROFICIENCY_BONUS } from '@pioneer/rules/sdk/testing';

import { deriveStatistics } from './derive-statistics';
import type { RuleInPlay } from './rule-in-play';
import { StatisticInputsJson } from './statistic-inputs';
import { inPlay } from './testing';

const DEX = StatisticDefinition.parse({
  slug: 'statistic:dex-cap',
  name: 'dex-cap',
  selector: 'dex-cap',
  domains: [],
  base: '@attr.dex.capped',
  kind: StatisticKind.Value,
});

const ATTRIBUTES = { str: 0, dex: 4, con: 0, int: 0, wis: 0, cha: 0 };

/** What a character with Dexterity +4 caps it at, wearing armour with `armour` as its cap (none when it is `'none'`). */
function capped(
  rules: ReadonlyArray<RuleInPlay>,
  armour: number | 'none' = 2,
  options: ReadonlyArray<string> = [],
): number {
  const bare = { level: 1, attributes: ATTRIBUTES, ranks: {} };
  const worn = armour === 'none' ? bare : { ...bare, dexterityCap: armour };
  const content = { definitions: [DEX], proficiencyBonus: PLAYER_CORE_PROFICIENCY_BONUS };

  const facts = new PredicateFacts(
    options.map((option) => RollOption.parse(option)),
    CORE_NAMESPACES,
  );

  const derived = deriveStatistics(content, StatisticInputsJson.parse(worn), { rules, facts });
  const result = derived.get(Selector.parse('dex-cap'));

  return result?.ok === true ? result.total : Number.NaN;
}

describe('DexterityCap elements', () => {
  test('cap Dexterity with no armour worn', () => {
    expect(capped([inPlay({ key: 'DexterityCap', value: 3 }, 'bands')], 'none')).toBe(3);
  });

  test('the lowest of the armour cap and the elements applies', () => {
    const rules = [
      inPlay({ key: 'DexterityCap', value: 1 }, 'stance'),
      inPlay({ key: 'DexterityCap', value: 3 }, 'rage', { rule: 1 }),
    ];

    expect(capped(rules)).toBe(1);
    expect(capped([inPlay({ key: 'DexterityCap', value: 3 }, 'rage')])).toBe(2);
  });

  test('one whose predicate fails, or depends on the situation, gives nothing', () => {
    const gated = inPlay(
      { key: 'DexterityCap', value: 0, predicate: { nodes: ['self:effect:rage'], roots: [0] } },
      'rage',
    );

    expect(capped([gated])).toBe(2);
    expect(capped([gated], 2, ['self:effect:rage'])).toBe(0);
  });

  test('without elements the inputs are as they were', () => {
    expect(capped([])).toBe(2);
    expect(capped([], 'none')).toBe(4);
  });
});
