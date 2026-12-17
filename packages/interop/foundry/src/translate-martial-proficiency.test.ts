import { describe, expect, test } from 'bun:test';

import { RuleElementKey } from '@pioneer/rules/rule-elements';
import { ContentId } from '@pioneer/rules/sdk';

import type { Fields } from './translate-choice-reads';
import { translateRules } from './translate-rules';
import type { RuleTranslation } from './translate-rules';

const ENTRY = ContentId.parse('00000000-0000-5000-8000-000000000000');

function translated(raw: Fields): RuleTranslation {
  return translateRules(ENTRY, [raw], {
    lang: {
      PF2E: {
        SpecificRule: {
          MartialProficiency: {
            MartialPolearmsAndSpears: 'Martial Polearms and Spears',
            SimpleFirearmsCrossbows: 'Simple Firearms and Crossbows',
          },
        },
        Weapon: { Base: { 'crescent-cross': 'Crescent Cross' } },
      },
    },
    values: { item: 'Item' },
  });
}

/** The rules of a translation that left nothing behind, widened so toEqual takes partial expected literals. */
function rulesOf(raw: Fields): ReadonlyArray<unknown> {
  const { rules, untranslated } = translated(raw);

  expect(untranslated).toEqual([]);

  // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
  return rules;
}

/** A MartialProficiency rule as Foundry writes it: the fields, under their key. */
function martial(fields: Fields): Fields {
  return { key: 'MartialProficiency', ...fields };
}

describe('MartialProficiency from Foundry', () => {
  test('a label with no slug names the proficiency, as Foundry derives it', () => {
    const rules = rulesOf(
      martial({
        definition: ['item:category:martial', { or: ['item:group:polearm', 'item:group:spear'] }],
        label: 'PF2E.SpecificRule.MartialProficiency.MartialPolearmsAndSpears',
        sameAs: 'simple',
      }),
    );

    expect(rules).toEqual([
      {
        key: RuleElementKey.MartialProficiency,
        definition: ['item:category:martial', { or: ['item:group:polearm', 'item:group:spear'] }],
        display: { label: 'Martial Polearms and Spears' },
        sameAs: 'simple',
        slug: 'martial-polearms-and-spears',
      },
    ]);
  });

  test('a base weapon label names a base weapon proficiency', () => {
    const rules = rulesOf(
      martial({ definition: ['item:base:crescent-cross'], label: 'PF2E.Weapon.Base.crescent-cross', sameAs: 'simple' }),
    );

    expect(rules).toEqual([expect.objectContaining({ slug: 'crescent-cross' })]);
  });

  test('a rank number is the rank by name, and a slug the rule gave is kept', () => {
    const rules = rulesOf(
      martial({
        definition: ['item:category:simple', { or: ['item:group:firearm', 'item:group:crossbow'] }],
        label: 'PF2E.SpecificRule.MartialProficiency.SimpleFirearmsCrossbows',
        slug: 'simple-firearms-crossbows',
        value: 2,
      }),
    );

    expect(rules).toEqual([expect.objectContaining({ slug: 'simple-firearms-crossbows', value: 'expert' })]);
  });

  test('a definition that reads a pick stays in the backlog', () => {
    const raw = martial({
      definition: ['item:base:{item|flags.system.rulesSelections.weapon}', 'item:category:advanced'],
      sameAs: 'martial',
      slug: 'advanced-student-of-archery-weapon',
    });

    const { rules, untranslated } = translated(raw);

    expect(rules).toEqual([]);

    expect(untranslated).toEqual([{ entry: ENTRY, key: 'MartialProficiency', raw }]);
  });

  test.each([
    { value: 1, expected: 'trained' },
    { value: 3, expected: 'master' },
    { value: 4, expected: 'legendary' },
    { value: 'expert', expected: 'expert' },
  ])('a value of $value reads as $expected', ({ value, expected }) => {
    const { rules } = translated(martial({ definition: ['item:category:martial'], slug: 'martial', value }));

    expect(rules[0]).toEqual(expect.objectContaining({ value: expected }));
  });

  test.each([0, 5, 1.5])('a value of %p names no rank, so the rule stays in the backlog', (value) => {
    const { rules, untranslated } = translated(
      martial({ definition: ['item:category:martial'], slug: 'martial', value }),
    );

    expect(rules).toEqual([]);
    expect(untranslated).toHaveLength(1);
  });
});
