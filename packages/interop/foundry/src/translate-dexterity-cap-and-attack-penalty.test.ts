import { describe, expect, test } from 'bun:test';

import { ContentId } from '@pioneer/rules/sdk';

import type { Fields } from './translate-choice-reads';
import { translateRules } from './translate-rules';
import type { RuleTranslation } from './translate-rules';

const ENTRY = ContentId.parse('00000000-0000-5000-8000-000000000000');

function translated(raw: Fields): RuleTranslation {
  return translateRules(ENTRY, [raw], { lang: {}, values: { item: '' } });
}

describe('DexterityModifierCap from Foundry', () => {
  test('is a DexterityCap, its predicate namespaced', () => {
    const { rules, untranslated } = translated({
      key: 'DexterityModifierCap',
      predicate: ['self:effect:rage'],
      value: 3,
    });

    expect(untranslated).toEqual([]);
    // SAFETY: widening only, so toEqual takes the partial expected literal.
    expect(rules as ReadonlyArray<unknown>).toEqual([
      { key: 'DexterityCap', predicate: ['self:effect:rage'], value: 3 },
    ]);
  });
});

describe('MultipleAttackPenalty from Foundry', () => {
  test('its selector is read as selectors', () => {
    const { rules, untranslated } = translated({
      key: 'MultipleAttackPenalty',
      predicate: ['agile', 'finisher'],
      selector: 'attack',
      value: -3,
    });

    expect(untranslated).toEqual([]);
    // SAFETY: widening only, so toEqual takes the partial expected literal.
    expect(rules as ReadonlyArray<unknown>).toEqual([
      {
        key: 'MultipleAttackPenalty',
        predicate: ['item:trait:agile', 'option:finisher'],
        selectors: ['attack'],
        value: -3,
      },
    ]);
  });
});
