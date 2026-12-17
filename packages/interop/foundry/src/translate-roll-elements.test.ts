import { describe, expect, test } from 'bun:test';

import { ContentId } from '@pioneer/rules/sdk';

import type { Fields } from './translate-choice-reads';
import { translateRules } from './translate-rules';
import type { RuleTranslation } from './translate-rules';

const ENTRY = ContentId.parse('00000000-0000-5000-8000-000000000000');

function translated(raw: Fields): RuleTranslation {
  return translateRules(ENTRY, [raw], { lang: {}, values: { item: '' } });
}

/** The rules of a translation that left nothing behind, widened so toEqual takes partial expected literals. */
function rulesOf(raw: Fields): ReadonlyArray<unknown> {
  const { rules, untranslated } = translated(raw);

  expect(untranslated).toEqual([]);

  // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
  return rules;
}

const BETTER = { success: 'one-degree-better' };

/** An AdjustDegreeOfSuccess that moves a success one degree better, unless the fields say otherwise. */
function degree(fields: Fields): Fields {
  return { key: 'AdjustDegreeOfSuccess', adjustment: BETTER, ...fields };
}

/** A RollTwice that keeps the lower roll, unless the fields say otherwise. */
function twice(fields: Fields): Fields {
  return { key: 'RollTwice', keep: 'lower', ...fields };
}

/** A SubstituteRoll of ten on initiative, unless the fields say otherwise. */
function substitute(fields: Fields): Fields {
  return { key: 'SubstituteRoll', selector: 'initiative', value: 10, ...fields };
}

describe('AdjustDegreeOfSuccess from Foundry', () => {
  test("a save is read as a statistic, and its predicate carries over, the fear it is against as the source's", () => {
    const rules = rulesOf(degree({ predicate: ['item:trait:fear'], selector: 'will' }));

    expect(rules).toEqual([
      {
        key: 'AdjustDegreeOfSuccess',
        selectors: ['save:will'],
        adjustment: BETTER,
        predicate: ['option:fear'],
      },
    ]);
  });

  test('a skill and Foundry’s check type carry over', () => {
    const rules = rulesOf(
      degree({ predicate: [{ or: ['action:climb', 'action:swim'] }], selector: 'athletics', type: 'skill' }),
    );

    expect(rules).toEqual([expect.objectContaining({ selectors: ['skill:athletics'], checkType: 'skill' })]);
  });

  test.each([
    ['saves', 'save'],
    ['skills', 'skill'],
    ['save', 'save'],
    ['skill', 'skill'],
  ])('Foundry’s check type %s carries over as %s', (type, checkType) => {
    const rules = rulesOf(degree({ selector: 'perception', type }));

    expect(rules).toEqual([{ key: 'AdjustDegreeOfSuccess', adjustment: BETTER, selectors: ['perception'], checkType }]);
  });

  test('a degree adjusted several ways, and all of them, carry over', () => {
    const rules = rulesOf(
      degree({ adjustment: { criticalFailure: 'to-success', failure: 'to-success' }, selector: 'skill-check' }),
    );

    expect(rules).toHaveLength(1);
  });
});

describe('RollTwice from Foundry', () => {
  test('several selectors and what to keep carry over', () => {
    const rules = rulesOf(twice({ selector: ['deception', 'diplomacy', 'intimidation', 'performance'] }));

    expect(rules).toEqual([
      {
        key: 'RollTwice',
        keep: 'lower',
        selectors: ['skill:deception', 'skill:diplomacy', 'skill:intimidation', 'skill:performance'],
      },
    ]);
  });

  test('removeAfterRoll: false is Foundry’s default and is dropped', () => {
    const rules = rulesOf(twice({ removeAfterRoll: false, selector: ['attack-roll', 'skill-check'] }));

    expect(rules).toEqual([expect.not.objectContaining({ removeAfterRoll: expect.anything() })]);
  });

  test.each([
    ['true, an effect spent by the roll,', true, 'perception'],
    ['if-enabled, an effect toggled on,', 'if-enabled', 'saving-throw'],
  ])('removeAfterRoll: %s becomes endsAfterRoll', (_case, removeAfterRoll, selector) => {
    const rules = rulesOf(twice({ keep: 'higher', removeAfterRoll, selector }));

    expect(rules).toEqual([{ key: 'RollTwice', keep: 'higher', selectors: [selector], endsAfterRoll: true }]);
  });
});

describe('SubstituteRoll from Foundry', () => {
  test('a fixed result for a check carries over', () => {
    const rules = rulesOf(
      substitute({
        predicate: ['action:recall-knowledge'],
        selector: 'skill-check',
        slug: 'assured-knowledge',
      }),
    );

    expect(rules).toEqual([
      {
        key: 'SubstituteRoll',
        selectors: ['skill-check'],
        slug: 'assured-knowledge',
        value: 10,
        predicate: ['action:recall-knowledge'],
      },
    ]);
  });

  test('a required substitution keeps required and drops its label and effect type', () => {
    const rules = rulesOf(
      substitute({
        effectType: 'fortune',
        label: 'PF2E.SpecificRule.Chronoskimmer.StabilizeLabel',
        predicate: ['chronoskimmer-dedication:stabilize'],
        required: true,
        slug: 'stabilize',
      }),
    );

    expect(rules).toEqual([
      {
        key: 'SubstituteRoll',
        predicate: ['chronoskimmer-dedication:stabilize'],
        required: true,
        selectors: ['initiative'],
        slug: 'stabilize',
        value: 10,
      },
    ]);
  });

  test('a misfortune effectType is kept', () => {
    const rules = rulesOf(substitute({ effectType: 'misfortune', slug: 'bad-omen', value: 1 }));

    expect(rules).toEqual([
      { key: 'SubstituteRoll', effectType: 'misfortune', selectors: ['initiative'], slug: 'bad-omen', value: 1 },
    ]);
  });

  test('required: false, Foundry’s default, is dropped', () => {
    const rules = rulesOf(substitute({ required: false, slug: 'optional-ten' }));

    expect(rules).toEqual([expect.not.objectContaining({ required: expect.anything() })]);
  });

  test.each([
    [
      'a skill read from a ChoiceSet pick',
      { selector: '{item|flags.system.rulesSelections.assurance}', slug: 'assurance' },
    ],
  ])('%s is kept for the backlog', (_case, fields) => {
    expect(translated(substitute(fields)).untranslated).toHaveLength(1);
  });
});
