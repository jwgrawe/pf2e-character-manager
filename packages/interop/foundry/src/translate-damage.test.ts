import { describe, expect, test } from 'bun:test';

import { RuleElementKey } from '@pioneer/rules/rule-elements';
import { ContentId } from '@pioneer/rules/sdk';

import type { Fields } from './translate-choice-reads';
import { translateRules } from './translate-rules';
import type { RuleTranslation } from './translate-rules';

const ENTRY = ContentId.parse('00000000-0000-5000-8000-000000000000');

function translated(raw: Fields): RuleTranslation {
  return translateRules(ENTRY, [raw], { lang: {}, values: { item: 'Hunter’s Edge' } });
}

/** The rules of a translation that left nothing behind, widened so toEqual takes partial expected literals. */
function rulesOf(raw: Fields): ReadonlyArray<unknown> {
  const { rules, untranslated } = translated(raw);

  expect(untranslated).toEqual([]);

  // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
  return rules;
}

/** How many elements a translation left in the backlog. */
function leftOver(raw: Fields): number {
  return translated(raw).untranslated.length;
}

/** A DamageDice element: the fields, under their key. Serves as input and as expected value. */
function damageDice(fields: Fields): Fields {
  return { key: RuleElementKey.DamageDice, ...fields };
}

/** A DamageDice of one d6, unless the fields say otherwise. */
function dice(fields: Fields): Fields {
  return damageDice({ diceNumber: 1, dieSize: 'd6', ...fields });
}

/** A DamageAlteration on strike damage, unless the fields say otherwise. */
function alteration(fields: Fields): Fields {
  return { key: RuleElementKey.DamageAlteration, selectors: ['strike-damage'], ...fields };
}

describe('DamageDice from Foundry', () => {
  test('dice of a size, with a category and a predicate', () => {
    const rules = rulesOf(
      dice({
        category: 'precision',
        hideIfDisabled: true,
        predicate: ['self:condition:undetected'],
        selector: 'strike-damage',
      }),
    );

    expect(rules).toEqual([
      damageDice({
        category: 'precision',
        diceNumber: 1,
        dieSize: 'd6',
        predicate: ['self:condition:undetected'],
        selectors: ['strike-damage'],
      }),
    ]);
  });

  test('a formula for the number of dice is in Pioneer spelling', () => {
    const rules = rulesOf(
      damageDice({ diceNumber: 'ternary(gte(@actor.level,18),2,1)', selector: 'melee-strike-damage' }),
    );

    expect(rules).toEqual([
      damageDice({ diceNumber: 'ternary(gte(@level, 18), 2, 1)', selectors: ['melee-strike-damage'] }),
    ]);
  });

  test('an override of the damage type, a critical-only die and a label', () => {
    const override = rulesOf(
      damageDice({ override: { damageType: 'bludgeoning' }, predicate: ['dazing-blow'], selector: 'strike-damage' }),
    );

    const critical = rulesOf(
      dice({
        critical: true,
        damageType: 'bleed',
        dieSize: 'd4',
        label: 'Bleeding Claws',
        selector: 'claw-damage',
      }),
    );

    expect(override).toHaveLength(1);
    expect(critical).toEqual([
      damageDice({
        critical: true,
        damageType: 'bleed',
        diceNumber: 1,
        display: { label: 'Bleeding Claws' },
        dieSize: 'd4',
        selectors: ['claw-damage'],
      }),
    ]);
  });

  test.each([
    ['a selector built from the item', { selector: '{item|id}-damage' }],
    [
      'a damage type picked by a ChoiceSet',
      { damageType: '{item|flags.system.rulesSelections.element}', selector: 'strike-damage' },
    ],
  ])('%s stays', (_case, fields) => {
    expect(leftOver(dice(fields))).toBe(1);
  });
});

describe('DamageAlteration from Foundry', () => {
  test('an alteration of the number of dice, and an override of the type', () => {
    const number = rulesOf(
      alteration({
        mode: 'add',
        predicate: ['palatine-strike'],
        property: 'dice-number',
        slug: 'strategic-strike',
        value: 2,
      }),
    );

    const type = rulesOf(alteration({ mode: 'override', property: 'damage-type', value: 'spirit' }));

    expect(type).toHaveLength(1);
    expect(number).toEqual([
      {
        key: RuleElementKey.DamageAlteration,
        mode: 'add',
        predicate: ['option:palatine-strike'],
        property: 'dice-number',
        selectors: ['strike-damage'],
        slug: 'strategic-strike',
        value: 2,
      },
    ]);
  });

  test('a selector built from the item stays', () => {
    const left = leftOver(
      alteration({
        mode: 'override',
        property: 'damage-type',
        selectors: ['{item|flags.system.rulesSelections.weapon}-damage'],
        value: 'spirit',
      }),
    );

    expect(left).toBe(1);
  });
});
