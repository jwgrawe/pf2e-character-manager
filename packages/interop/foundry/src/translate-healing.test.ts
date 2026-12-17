import { describe, expect, test } from 'bun:test';

import { RuleElementKey } from '@pioneer/rules/rule-elements';
import { ContentId } from '@pioneer/rules/sdk';

import type { Fields } from './translate-choice-reads';
import { translateRules } from './translate-rules';
import type { RuleTranslation } from './translate-rules';

const ENTRY = ContentId.parse('00000000-0000-5000-8000-000000000000');

function translated(raw: Fields): RuleTranslation {
  return translateRules(ENTRY, [raw], { lang: {}, values: { item: '' } });
}

describe('FastHealing written with its empty fields', () => {
  test('a blank details and no deactivators are dropped', () => {
    const { rules, untranslated } = translated({
      deactivatedBy: [],
      details: '',
      key: 'FastHealing',
      type: 'regeneration',
      value: 5,
    });

    expect(untranslated).toEqual([]);
    // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
    // The wider type lets toEqual take the partial expected literals.
    expect(rules as ReadonlyArray<unknown>).toEqual([
      { key: RuleElementKey.FastHealing, type: 'regeneration', value: 5 },
    ]);
  });

  test('details with text are kept for the backlog', () => {
    const { untranslated } = translated({ details: '3', key: 'FastHealing', value: 1 });

    expect(untranslated).toHaveLength(1);
  });

  test('a value read from the badge of the item carries over', () => {
    const { rules, untranslated } = translated({
      key: 'FastHealing',
      type: 'regeneration',
      value: '@item.system.badge.value * 5',
    });

    expect(untranslated).toEqual([]);
    expect(rules).toMatchObject([{ value: '@item.value * 5' }]);
  });
});

describe('TempHP events', () => {
  test('the events Foundry writes carry over', () => {
    const { rules, untranslated } = translated({
      events: { onCreate: false, onTurnStart: true },
      key: 'TempHP',
      value: 10,
    });

    expect(untranslated).toEqual([]);
    expect(rules).toMatchObject([
      { key: RuleElementKey.TempHP, events: { onCreate: false, onTurnStart: true }, value: 10 },
    ]);
  });
});

describe('FastHealing from Foundry', () => {
  test('a number and a formula of the item level carry over', () => {
    const { rules, untranslated } = translated({ key: 'FastHealing', value: '@item.level * 2' });

    expect(untranslated).toEqual([]);
    // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
    // The wider type lets toEqual take the partial expected literals.
    expect(rules as ReadonlyArray<unknown>).toEqual([{ key: RuleElementKey.FastHealing, value: '@item.level * 2' }]);
  });

  test('regeneration and what deactivates it carry over', () => {
    const { rules, untranslated } = translated({
      key: 'FastHealing',
      type: 'regeneration',
      deactivatedBy: ['acid', 'fire'],
      value: 15,
    });

    expect(untranslated).toEqual([]);
    // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
    // The wider type lets toEqual take the partial expected literals.
    expect(rules as ReadonlyArray<unknown>).toEqual([
      { key: RuleElementKey.FastHealing, type: 'regeneration', deactivatedBy: ['acid', 'fire'], value: 15 },
    ]);
  });

  test('a ternary value is kept in Pioneer formula spelling', () => {
    const { untranslated } = translated({ key: 'FastHealing', value: 'ternary(gte(@item.level,9),20,15)' });

    expect(untranslated).toEqual([]);
  });
});

describe('TempHP from Foundry', () => {
  test.each([8, '@actor.level', '@item.level*5', '@actor.system.abilities.con.mod + @actor.level'])(
    'a value of %j carries over',
    (value) => {
      const { rules, untranslated } = translated({ key: 'TempHP', value });

      expect(untranslated).toEqual([]);
      expect(rules).toHaveLength(1);
    },
  );

  test('a value read from a pick is kept for the backlog', () => {
    const { rules, untranslated } = translated({
      key: 'TempHP',
      value: '2*@item.flags.system.rulesSelections.rank',
    });

    expect(rules).toEqual([]);
    expect(untranslated).toHaveLength(1);
  });
});
