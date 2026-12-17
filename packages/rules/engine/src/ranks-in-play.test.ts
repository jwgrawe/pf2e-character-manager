import { describe, expect, test } from 'bun:test';

import { PredicateFacts } from '@pioneer/rules/predicate';
import { RollOption } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES, predicateTable } from '@pioneer/rules/sdk/testing';
import type { JsonValue, RuleJson } from '@pioneer/rules/sdk/testing';

import { ranksInPlay } from './ranks-in-play';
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
