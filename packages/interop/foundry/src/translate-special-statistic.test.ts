import { describe, expect, test } from 'bun:test';

import { ContentId } from '@pioneer/rules/sdk';

import { translateRules } from './translate-rules';

const ENTRY = ContentId.parse('00000000-0000-5000-8000-000000000000');
const CONTEXT = { lang: { PF2E: { TraitImpulse: 'Impulse' } }, values: { item: 'Impulses' } };

describe('SpecialStatistic translation', () => {
  test('a statistic extending a class extends the class DC, and its label is the display label', () => {
    const impulse = {
      key: 'SpecialStatistic',
      slug: 'impulse',
      type: 'attack-roll',
      extends: 'kineticist',
      label: 'PF2E.TraitImpulse',
    };

    const { rules, untranslated } = translateRules(ENTRY, [impulse], CONTEXT);

    expect(untranslated).toEqual([]);
    // SAFETY: widening only, so toEqual takes the partial expected literal.
    expect(rules as ReadonlyArray<unknown>).toEqual([
      {
        key: 'SpecialStatistic',
        slug: 'impulse',
        type: 'attack-roll',
        extends: 'class-dc',
        display: { label: 'Impulse' },
      },
    ]);
  });

  test('a statistic extending the spell statistics stays as it is', () => {
    const deviant = { key: 'SpecialStatistic', slug: 'deviant', type: 'attack-roll', extends: 'class-spell' };

    const { rules, untranslated } = translateRules(ENTRY, [deviant], CONTEXT);

    expect(untranslated).toEqual([]);
    // SAFETY: widening only, so toEqual takes the partial expected literal.
    expect(rules as ReadonlyArray<unknown>).toEqual([deviant]);
  });

  test('a statistic that casts items needs no type, and its predicate is namespaced', () => {
    const scroll = {
      key: 'SpecialStatistic',
      slug: 'scroll-thaumaturgy',
      extends: 'thaumaturge',
      itemCasting: { tradition: 'occult', predicate: ['item:category:scroll'] },
    };

    const { rules, untranslated } = translateRules(ENTRY, [scroll], CONTEXT);

    expect(untranslated).toEqual([]);
    expect(rules).toMatchObject([
      { key: 'SpecialStatistic', extends: 'class-dc', itemCasting: { tradition: 'occult' } },
    ]);
  });

  test.each([
    [
      'one that casts items with a predicate it cannot read',
      { key: 'SpecialStatistic', slug: 'scroll', extends: 'thaumaturge', itemCasting: { predicate: [{ nope: 1 }] } },
    ],
    ['one extending a skill', { key: 'SpecialStatistic', slug: 'grip', type: 'check', extends: 'athletics' }],
    ['one with no type', { key: 'SpecialStatistic', slug: 'impulse', extends: 'kineticist' }],
    ['one that extends nothing', { key: 'SpecialStatistic', slug: 'hurl-net', type: 'attack-roll' }],
  ])('%s is kept for the backlog', (_name, raw) => {
    const { rules, untranslated } = translateRules(ENTRY, [raw], CONTEXT);

    expect(rules).toEqual([]);
    expect(untranslated).toEqual([{ entry: ENTRY, key: 'SpecialStatistic', raw }]);
  });
});
