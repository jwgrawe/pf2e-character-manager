import { describe, expect, test } from 'bun:test';

import { RuleElementKey } from '@pioneer/rules/rule-elements';
import { ContentId } from '@pioneer/rules/sdk';

import type { Fields } from './translate-choice-reads';
import { translateRules } from './translate-rules';
import type { RuleTranslation } from './translate-rules';

const ENTRY = ContentId.parse('00000000-0000-5000-8000-000000000000');

function translated(raw: Fields, weapon = false): RuleTranslation {
  return translateRules(ENTRY, [raw], {
    lang: {},
    values: { item: 'Fearcutter' },
    weapon,
  });
}

describe("a weapon's rules aimed at its own rolls", () => {
  test("a DamageDice on {item|id}-damage reaches the weapon's own damage", () => {
    const { rules, untranslated } = translated(
      { diceNumber: 1, dieSize: 'd6', key: 'DamageDice', selector: '{item|id}-damage' },
      true,
    );

    expect(untranslated).toEqual([]);
    expect(rules).toMatchObject([{ key: RuleElementKey.DamageDice, selectors: ['etched-damage'] }]);
  });

  test("a Note on a list of {item|_id}-attack selectors reaches the weapon's own attack", () => {
    const { rules, untranslated } = translated(
      {
        key: 'Note',
        outcome: ['criticalSuccess'],
        selector: ['{item|_id}-attack'],
        text: '<p>Extra.</p>',
        title: '{item|name}',
      },
      true,
    );

    expect(untranslated).toEqual([]);
    expect(rules).toMatchObject([{ key: RuleElementKey.Note, selectors: ['etched-attack'], title: 'Fearcutter' }]);
  });

  test("a DamageAlteration on {item|id}-damage reaches the weapon's own damage", () => {
    const { rules, untranslated } = translated(
      {
        key: 'DamageAlteration',
        mode: 'override',
        property: 'damage-type',
        selectors: ['{item|id}-damage'],
        value: 'bludgeoning',
      },
      true,
    );

    expect(untranslated).toEqual([]);
    expect(rules).toMatchObject([{ selectors: ['etched-damage'] }]);
  });

  test('an entry that is no weapon keeps the element for the backlog', () => {
    const { untranslated } = translated({
      diceNumber: 1,
      dieSize: 'd6',
      key: 'DamageDice',
      selector: '{item|id}-damage',
    });

    expect(untranslated).toHaveLength(1);
  });

  test('a roll Pioneer makes no domain for stays in the backlog', () => {
    const { untranslated } = translated(
      { diceNumber: 1, dieSize: 'd6', key: 'DamageDice', selector: '{item|id}-inline-damage' },
      true,
    );

    expect(untranslated).toHaveLength(1);
  });
});
