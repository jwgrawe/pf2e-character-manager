import { describe, expect, test } from 'bun:test';

import { PredicateFacts } from '@pioneer/rules/predicate';
import { RollOption, Selector, StatisticDefinition, StatisticKind } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES, PLAYER_CORE_PROFICIENCY_BONUS, predicateTable } from '@pioneer/rules/sdk/testing';
import type { JsonValue, RuleJson } from '@pioneer/rules/sdk/testing';

import { deriveStatistics } from './derive-statistics';
import { ranksInPlay, withRanksInPlay } from './ranks-in-play';
import type { ModifierInputs } from './rule-in-play';
import { StatisticInputsJson } from './statistic-inputs';
import { inPlay } from './testing';

const proficiency = (selector: string, rank: string, predicate?: ReadonlyArray<JsonValue>): RuleJson => {
  const element = { key: 'Proficiency', selector, rank };

  return predicate === undefined ? element : { ...element, predicate: predicateTable(predicate) };
};

const martial = (extra: Record<string, JsonValue>): RuleJson => ({
  ...extra,
  key: 'MartialProficiency',
  slug: 'm',
  definition: { nodes: [], roots: [] },
});

function ranksOf(elements: ReadonlyArray<RuleJson>, options: ReadonlyArray<string> = []): Record<string, string> {
  const rules = elements.map((element, rule) => inPlay(element, 'cleric', { rule }));

  const facts = new PredicateFacts(
    options.map((option) => RollOption.parse(option)),
    CORE_NAMESPACES,
  );

  return Object.fromEntries(ranksInPlay({ rules, facts }));
}

describe('ranksInPlay', () => {
  test('each Proficiency element raises its selector, the highest raise winning in any order', () => {
    const elements = [
      proficiency('save:will', 'expert'),
      proficiency('perception', 'trained'),
      proficiency('save:will', 'master'),
      proficiency('save:will', 'trained'),
    ];

    expect(ranksOf(elements)).toEqual({ 'save:will': 'master', perception: 'trained' });
  });

  test('a raise whose predicate fails or is unknown raises nothing', () => {
    const elements = [
      proficiency('class-dc', 'trained'),
      proficiency('class-dc', 'expert', [{ gte: ['self:level', 9] }]),
      proficiency('perception', 'expert', ['terrain:forest']),
    ];

    expect(ranksOf(elements, ['self:level:1'])).toEqual({ 'class-dc': 'trained' });
  });

  test('a MartialProficiency takes its sameAs category rank, held to maxRank, or its value, trained when it has none', () => {
    expect(ranksOf([proficiency('attack:simple', 'expert'), martial({ sameAs: 'simple' })])).toEqual({
      'attack:simple': 'expert',
      'attack:m': 'expert',
    });
    expect(ranksOf([proficiency('attack:simple', 'master'), martial({ sameAs: 'simple', maxRank: 'expert' })])).toEqual(
      {
        'attack:simple': 'master',
        'attack:m': 'expert',
      },
    );
    expect(ranksOf([martial({})])).toEqual({ 'attack:m': 'trained' });
    expect(ranksOf([martial({ value: 'master' })])).toEqual({ 'attack:m': 'master' });
    expect(ranksOf([martial({ kind: 'defense' })])).toEqual({});
    expect(ranksOf([martial({ sameAs: 'simple' })])).toEqual({});
  });

  test('other rule elements raise nothing', () => {
    expect(ranksOf([{ key: 'FlatModifier', type: 'item', value: 1, selectors: ['ac'] }])).toEqual({});
  });

  test('a spellcasting entry makes the character trained in spellcasting, and a raise lifts it further', () => {
    const entry = {
      key: 'SpellcastingEntry',
      slug: 'cleric',
      tradition: 'divine',
      attribute: 'wis',
      preparation: 'prepared',
    };

    expect(ranksOf([entry])).toEqual({ spellcasting: 'trained' });
    expect(ranksOf([proficiency('spellcasting', 'expert'), entry])).toEqual({ spellcasting: 'expert' });
  });

  test('a spellcasting entry whose predicate fails trains nothing', () => {
    const entry = {
      key: 'SpellcastingEntry',
      slug: 'wizard',
      tradition: 'arcane',
      attribute: 'int',
      preparation: 'prepared',
      predicate: { nodes: ['class:wizard'], roots: [0] },
    };

    expect(ranksOf([entry], ['class:cleric'])).toEqual({});
  });
});

/** A level 5 character trained in Diplomacy and expert in Will by its build, as `StatisticInputs` carry them. */
const built = StatisticInputsJson.parse({
  level: 5,
  attributes: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 2 },
  ranks: { 'skill:diplomacy': 'trained', 'save:will': 'expert' },
});

function modifiersOf(elements: ReadonlyArray<RuleJson>, options: ReadonlyArray<string> = []): ModifierInputs {
  const rules = elements.map((element, rule) => inPlay(element, 'gloam', { rule }));
  const facts = new PredicateFacts(
    options.map((option) => RollOption.parse(option)),
    CORE_NAMESPACES,
  );

  return { rules, facts };
}

describe('withRanksInPlay (E3: proficiency from items and effects)', () => {
  test("an item's Proficiency element raises a rank the build left untrained, while its predicate holds", () => {
    const raise = proficiency('skill:deception', 'trained', ['self:effect:mirror']);
    const deception = Selector.parse('skill:deception');

    expect(withRanksInPlay(built, modifiersOf([raise], ['self:effect:mirror'])).ranks.get(deception)).toBe('trained');
    expect(withRanksInPlay(built, modifiersOf([raise])).ranks.get(deception)).toBeUndefined();
  });

  test("never lowers the build's own rank, and returns the inputs unchanged when nothing is raised", () => {
    const modifiers = modifiersOf([proficiency('save:will', 'trained'), proficiency('skill:diplomacy', 'trained')]);

    expect(withRanksInPlay(built, modifiers)).toBe(built);
  });

  test('deriveStatistics reads the raised rank, so the proficiency bonus joins the total', () => {
    const deception = StatisticDefinition.parse({
      slug: 'statistic:skill-deception',
      name: 'Deception',
      selector: 'skill:deception',
      domains: [],
      base: '@attr.cha + @prof.skill.deception',
      kind: StatisticKind.Check,
    });

    const content = { definitions: [deception], proficiencyBonus: PLAYER_CORE_PROFICIENCY_BONUS };
    const total = (options: ReadonlyArray<string>): unknown => {
      const raise = proficiency('skill:deception', 'trained', ['self:effect:mirror']);
      const derived = deriveStatistics(content, built, modifiersOf([raise], options));
      const result = derived.get(Selector.parse('skill:deception'));

      return result?.ok === true ? result.total : result;
    };

    expect(total(['self:effect:mirror'])).toBe(2 + 2 + 5);
    expect(total([])).toBe(2);
  });
});
