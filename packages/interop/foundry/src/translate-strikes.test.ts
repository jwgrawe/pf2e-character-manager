import { describe, expect, test } from 'bun:test';

import { RuleElementKey } from '@pioneer/rules/rule-elements';
import { ContentId } from '@pioneer/rules/sdk';

import type { Fields } from './translate-choice-reads';
import { translateRules } from './translate-rules';
import type { RuleTranslation } from './translate-rules';

const ENTRY = ContentId.parse('00000000-0000-5000-8000-000000000000');

/** Foundry writes a melee attack's range as `null`. */
const NO_RANGE: unknown = JSON.parse('null');
const LANG = { PF2E: { Weapon: { Base: { claw: 'Claw' } } } };

/** A claw-like unarmed attack of one die. */
function unarmed(damageType: string, die: string): Fields {
  return { category: 'unarmed', damage: { base: { damageType, dice: 1, die } } };
}

/** The start of an AdjustStrike that adds to a weapon. */
const ADD_TO_STRIKE: Fields = { key: RuleElementKey.AdjustStrike, mode: 'add' };

const LABEL = 'PF2E.Weapon.Base.claw';

function translated(raw: Fields): RuleTranslation {
  return translateRules(ENTRY, [raw], { lang: LANG, values: { item: 'Animal Feature' } });
}

/** A Strike of the given fields. */
function strike(fields: Fields): Fields {
  return { key: RuleElementKey.Strike, ...fields };
}

/** An AdjustStrike that adds to a weapon, with the given fields. */
function adjust(fields: Fields): Fields {
  return { ...ADD_TO_STRIKE, ...fields };
}

/** The first rule of a translation that left nothing behind. */
function onlyRule(raw: Fields): unknown {
  const { rules, untranslated } = translated(raw);

  expect(untranslated).toEqual([]);

  return rules[0];
}

/** What a translation left behind. */
function leftOver(raw: Fields): number {
  return translated(raw).untranslated.length;
}

describe('Strike from Foundry', () => {
  test('an attack of its own drops the base type and a null range, and is named by its label', () => {
    const rule = onlyRule(
      strike({
        baseType: 'claw',
        img: 'icons/creatures/claws/claw-talons-glowing-orange.webp',
        ...unarmed('slashing', 'd6'),
        label: LABEL,
        predicate: ['animal-feature:claw'],
        range: NO_RANGE,
        slug: 'claw',
        traits: ['agile', 'finesse', 'magical', 'unarmed'],
      }),
    );

    expect(rule).toEqual({
      key: RuleElementKey.Strike,
      category: 'unarmed',
      damage: { dice: 1, die: 'd6', damageType: 'slashing' },
      display: { label: 'Claw' },
      predicate: ['animal-feature:claw'],
      slug: 'claw',
      traits: ['agile', 'finesse', 'magical', 'unarmed'],
    });
  });

  test('the brawling group and a range increment are kept', () => {
    const rule = onlyRule(
      strike({
        baseType: 'jaws',
        ...unarmed('piercing', 'd6'),
        group: 'brawling',
        range: 20,
        slug: 'razortooth-jaws',
        traits: ['finesse'],
      }),
    );

    expect(rule).toMatchObject({ group: 'brawling', range: 20, slug: 'razortooth-jaws' });
  });

  test('a dice count read from a formula stays', () => {
    const left = leftOver(
      strike({
        category: 'unarmed',
        damage: { base: { damageType: 'slashing', dice: 'ternary(gte(@item.level, 10), 4, 2)', die: 'd6' } },
        slug: 'moon-frenzy-claws',
      }),
    );

    expect(left).toBe(1);
  });
});

describe('AdjustStrike from Foundry', () => {
  test('the definition becomes the weapons the adjustment reaches', () => {
    const rule = onlyRule(
      adjust({
        definition: ['item:deity-favored'],
        predicate: ['divine-rebuttal', 'self:trait:holy'],
        property: 'traits',
        value: 'holy',
      }),
    );

    expect(rule).toEqual({
      ...ADD_TO_STRIKE,
      predicate: ['option:divine-rebuttal', 'self:trait:holy'],
      property: 'traits',
      strikes: ['item:deity-favored'],
      value: 'holy',
    });
  });

  test.each([
    ['a material', { definition: ['item:slug:slag-may-claw'], property: 'materials', value: 'silver' }],
    ['a property rune', { definition: ['item:ranged'], property: 'property-runes', value: 'ghost-touch' }],
  ])('%s is added to a weapon named by its slug', (_case, fields) => {
    const rule = onlyRule(adjust(fields));

    expect(rule).toMatchObject({ strikes: fields.definition, property: fields.property, value: fields.value });
  });

  test('one that reaches every Strike has no weapons named', () => {
    const rule = onlyRule(adjust({ property: 'property-runes', value: 'holy' }));

    expect(rule).not.toHaveProperty('strikes');
  });

  test('a range increment is changed by a number', () => {
    const rule = onlyRule({
      definition: ['item:thrown'],
      key: RuleElementKey.AdjustStrike,
      mode: 'multiply',
      property: 'range-increment',
      value: 2,
    });

    expect(rule).toMatchObject({ mode: 'multiply', property: 'range-increment', value: 2 });
  });

  test.each([
    ['a weapon read from the item', { definition: ['item:id:{item|_id}'], property: 'materials', value: 'silver' }],
    ['a value read from a pick', { property: 'property-runes', value: '{item|flags.system.rulesSelections.rune}' }],
    [
      'a roll domain',
      { property: 'property-runes', selectors: ['strike-attack-roll', 'strike-damage'], value: 'ghost-touch' },
    ],
  ])('an adjustment of %s stays', (_case, fields) => {
    expect(leftOver(adjust(fields))).toBe(1);
  });
});

describe('AdjustStrike that cannot apply yet from Foundry', () => {
  test.each([
    ['weapon-traits, which a granted attack never runs through', { property: 'weapon-traits' }],
    ['an activation read from the weapon', { predicate: ['item:melee'], property: 'traits' }],
    ['an activation read from the target', { predicate: ['target:trait:incorporeal'], property: 'traits' }],
  ])('%s stays', (_case, extra) => {
    expect(leftOver(adjust({ definition: ['item:slug:fist'], value: 'divine', ...extra }))).toBe(1);
  });
});

describe('Strike from Foundry without a slug', () => {
  test.each([
    ['its base type', { baseType: 'jaws', ...unarmed('piercing', 'd8'), predicate: ['shifting-form:jaws'] }, 'jaws'],
    ['its label', { ...unarmed('piercing', 'd6'), group: 'brawling', range: NO_RANGE }, 'claw'],
  ])('an attack of its own is named by %s', (_case, fields, slug) => {
    const rule = onlyRule(strike({ label: LABEL, ...fields }));

    expect(rule).toMatchObject({ slug });
  });

  test('a range read as an increment is a range', () => {
    const rule = onlyRule(strike({ ...unarmed('bludgeoning', 'd4'), label: LABEL, range: { increment: 30 } }));

    expect(rule).toMatchObject({ range: 30 });
  });

  test('an attack with no base type or label is named by the item that holds it', () => {
    const rule = onlyRule(strike({ ...unarmed('fire', 'd4'), range: { increment: 20 }, traits: ['unarmed'] }));

    expect(rule).toMatchObject({ slug: 'animal-feature', range: 20 });
  });

  test.each([
    ['a maximum only', { max: 20 }],
    ['an increment and a maximum', { increment: 30, max: 60 }],
  ])('a range of %s stays, as Pioneer has no maximum range', (_case, range) => {
    const left = leftOver(
      strike({ ...unarmed('mental', 'd4'), group: 'sling', range, slug: 'sprites-spark', traits: ['unarmed'] }),
    );

    expect(left).toBe(1);
  });

  test('a repeated trait is kept once, and replaceAll false is dropped while true stays', () => {
    const added = onlyRule(
      strike({
        ...unarmed('slashing', 'd6'),
        replaceAll: false,
        slug: 'gale-blossom',
        traits: ['agile', 'nonlethal', 'unarmed', 'nonlethal'],
      }),
    );

    const replacing = translated(strike({ ...unarmed('slashing', 'd6'), replaceAll: true, slug: 'frenzied-claw' }));

    expect(added).toMatchObject({ traits: ['agile', 'nonlethal', 'unarmed'] });
    expect(added).not.toHaveProperty('replaceAll');
    expect(replacing.untranslated).toHaveLength(1);
    expect(replacing.untranslated[0]?.raw).toMatchObject({ replaceAll: true });
  });

  test('an attack with no name to be had, and a fist, stay as they were', () => {
    const torch = translateRules(
      ENTRY,
      [
        strike({
          category: 'simple',
          damage: { base: { damageType: 'bludgeoning', dice: 1, die: 'd4' } },
          otherTags: ['improvised'],
        }),
      ],
      { lang: LANG, values: { item: '' } },
    );

    expect(torch.untranslated).toHaveLength(1);
    expect(translated(strike({ fist: true })).rules).toEqual([{ key: RuleElementKey.Strike, fist: true }]);
  });
});
