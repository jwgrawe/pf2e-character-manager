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

/** The rules of a translation that left nothing behind, widened so toEqual takes partial expected literals. */
function rulesOf(raw: Fields): ReadonlyArray<unknown> {
  const { rules, untranslated } = translated(raw);

  expect(untranslated).toEqual([]);

  // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
  return rules;
}

/** A FlatModifier: the fields, under their key. Serves as input and as expected value. */
function flat(fields: Fields): Fields {
  return { key: RuleElementKey.FlatModifier, ...fields };
}

/** An AdjustModifier: the fields, under their key. Serves as input and as expected value. */
function adjust(fields: Fields): Fields {
  return { key: RuleElementKey.AdjustModifier, ...fields };
}

describe('AdjustModifier from Foundry', () => {
  test('a relabel, which only renames the modifier line, is dropped', () => {
    const rules = rulesOf(
      adjust({ mode: 'add', relabel: 'Double Shot', selector: 'ranged-attack-roll', slug: 'double-shot', value: 4 }),
    );

    expect(rules[0]).toMatchObject({ selectors: ['ranged-attack-roll'], slug: 'double-shot' });
    expect(rules[0]).not.toHaveProperty('relabel');
  });
});

describe('AdjustModifier that cannot apply yet from Foundry', () => {
  test.each([
    { name: 'a per-line bonus condition', extra: { predicate: ['bonus:slug:mage-armor'], selector: 'ac', value: 1 } },
    { name: 'an armour bonus line by slug', extra: { selector: 'ac', slug: 'explorers-clothing', value: 4 } },
  ])('$name stays', ({ extra }) => {
    const { untranslated } = translated(adjust({ mode: 'add', ...extra }));

    expect(untranslated).toHaveLength(1);
  });
});

describe('FlatModifier from Foundry', () => {
  test('a selector becomes selectors, a skill or save by its statistic and a domain as it is', () => {
    const rules = rulesOf(
      flat({ selector: ['diplomacy', 'reflex', 'saving-throw', 'ac'], type: 'circumstance', value: 2 }),
    );

    expect(rules).toEqual([
      flat({
        selectors: ['skill:diplomacy', 'save:reflex', 'saving-throw', 'ac'],
        type: 'circumstance',
        value: 2,
      }),
    ]);
  });

  test('a bare selector is one selector, and an omitted type is untyped', () => {
    const rules = rulesOf(flat({ selector: 'strike-damage', value: 1 }));

    expect(rules).toEqual([flat({ selectors: ['strike-damage'], type: 'untyped', value: 1 })]);
  });

  test('hideIfDisabled is dropped and the label becomes the display label', () => {
    const rules = rulesOf(
      flat({ hideIfDisabled: true, label: 'Educate Allies', selector: 'perception', type: 'status', value: 1 }),
    );

    expect(rules).toEqual([
      flat({ display: { label: 'Educate Allies' }, selectors: ['perception'], type: 'status', value: 1 }),
    ]);
  });

  test.each([
    { name: 'removeAfterRoll', extra: { removeAfterRoll: 'if-enabled' } },
    { name: 'requiresEquipped', extra: { requiresEquipped: false } },
    { name: 'a damage category', extra: { damageType: 'acid', damageCategory: 'splash' } },
    { name: 'a selector built from the item', extra: { selector: '{item|id}-ranged-damage' } },
  ])('$name has no Pioneer meaning yet, so the element is kept for the backlog', ({ extra }) => {
    const raw = flat({ selector: 'damage', type: 'status', value: 1, ...extra });
    const { rules, untranslated } = translated(raw);

    expect(rules).toEqual([]);
    expect(untranslated).toEqual([{ entry: ENTRY, key: RuleElementKey.FlatModifier, raw }]);
  });
});

describe('predicates from Foundry', () => {
  test('a misspelt inflicts option is the condition it means', () => {
    const { rules } = translated(
      flat({
        predicate: [{ or: ['item:trait:sleep', 'inflicts:paralysis', 'inflicts:immobolized', 'inflicts:prone'] }],
        selector: 'will',
        type: 'status',
        value: 1,
      }),
    );

    expect(rules[0]).toMatchObject({
      predicate: [{ or: ['option:sleep', 'inflicts:paralyzed', 'inflicts:immobilized', 'inflicts:prone'] }],
    });
  });

  test("a trait of what a save, check or AC is against is the source's option, not the character's item (E4)", () => {
    const bravery = rulesOf({
      key: 'AdjustDegreeOfSuccess',
      selector: 'will',
      adjustment: { success: 'one-degree-better' },
      predicate: ['item:trait:fear'],
    });

    const wrap = rulesOf(
      flat({
        predicate: [{ or: ['item:trait:mental', { not: 'item:trait:emotion' }] }],
        selector: ['saving-throw', 'perception'],
        type: 'status',
        value: 1,
      }),
    );

    expect(bravery[0]).toMatchObject({ predicate: ['option:fear'] });
    expect(wrap[0]).toMatchObject({ predicate: [{ or: ['option:mental', { not: 'option:emotion' }] }] });
  });

  test("a trait on a Strike's roll stays the weapon's, as does one beside a Strike's selector", () => {
    const thief = rulesOf(
      flat({ predicate: ['item:trait:finesse'], selector: 'melee-strike-damage', type: 'untyped', value: 1 }),
    );

    const mixed = rulesOf(
      flat({ predicate: ['item:trait:agile'], selector: ['saving-throw', 'strike-damage'], type: 'status', value: 1 }),
    );

    expect(thief[0]).toMatchObject({ predicate: ['item:trait:finesse'] });
    expect(mixed[0]).toMatchObject({ predicate: ['item:trait:agile'] });
  });

  test('a bare roll option gets a namespace, in compounds and comparisons too', () => {
    const rules = rulesOf(
      flat({
        predicate: [
          'action:make-an-impression',
          'devils-bargain',
          { or: ['poison', { not: 'disease' }] },
          { gte: ['self:level', 5] },
        ],
        selector: 'diplomacy',
        type: 'item',
        value: 2,
      }),
    );

    expect(rules[0]).toMatchObject({
      predicate: [
        'action:make-an-impression',
        'option:devils-bargain',
        { or: ['option:poison', { not: 'option:disease' }] },
        { gte: ['self:level', 5] },
      ],
    });
  });
});

describe('AdjustModifier from Foundry', () => {
  test('a selector becomes selectors, and the mode and slug stay', () => {
    const rules = rulesOf(
      adjust({
        mode: 'upgrade',
        predicate: ['beastmasters-sigil:major'],
        selector: 'saving-throw',
        slug: 'sigil-bonus',
        value: 2,
      }),
    );

    expect(rules).toEqual([
      adjust({
        mode: 'upgrade',
        predicate: ['beastmasters-sigil:major'],
        selectors: ['saving-throw'],
        slug: 'sigil-bonus',
        value: 2,
      }),
    ]);
  });

  test('suppressing the modifiers of a slug needs no type', () => {
    const rules = rulesOf(adjust({ selector: 'ac', slug: 'cover', suppress: true }));

    expect(rules).toEqual([adjust({ selectors: ['ac'], slug: 'cover', suppress: true })]);
  });

  test.each([
    { name: 'a type', extra: { type: 'status' } },
    { name: 'maxApplications', extra: { maxApplications: 1 } },
  ])('$name has no Pioneer meaning yet, so the element is kept for the backlog', ({ extra }) => {
    const raw = adjust({ mode: 'add', selector: 'ac', value: 1, ...extra });

    expect(translated(raw).untranslated).toEqual([{ entry: ENTRY, key: RuleElementKey.AdjustModifier, raw }]);
  });
});
