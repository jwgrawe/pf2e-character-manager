import { describe, expect, test } from 'bun:test';

import { RuleElement } from './rule-element';

const valid: Array<object> = [
  { key: 'SpecialStatistic', slug: 'impulse', extends: 'class-dc' },
  { key: 'SpecialStatistic', slug: 'impulse', type: 'attack-roll', extends: 'class-dc', display: { label: 'Impulse' } },
  {
    key: 'SpecialStatistic',
    slug: 'grip',
    type: 'check',
    extends: 'class-dc',
    predicate: { nodes: ['feat:grip'], roots: [0] },
  },
  { key: 'SpecialStatistic', slug: 'deviant', type: 'attack-roll', extends: 'class-spell' },
  {
    key: 'SpecialStatistic',
    slug: 'scroll-thaumaturgy',
    extends: 'class-dc',
    itemCasting: { tradition: 'occult', predicate: { nodes: ['item:category:scroll'], roots: [0] } },
  },
];

const invalid: Array<object> = [
  { key: 'SpecialStatistic', slug: 'impulse' },
  { key: 'SpecialStatistic', extends: 'class-dc' },
  { key: 'SpecialStatistic', slug: 'impulse', type: 'simple', extends: 'class-dc' },
  { key: 'SpecialStatistic', slug: 'impulse', extends: 'athletics' },
  { key: 'SpecialStatistic', slug: 'impulse', extends: 'class-dc', itemCasting: { tradition: 'psionic' } },
  { key: 'SpecialStatistic', slug: 'impulse', extends: 'class-dc', itemCasting: { reach: 1 } },
];

describe('SpecialStatistic', () => {
  test.each(valid)('parses %j', (element) => {
    expect(RuleElement.safeParse(element).success).toBe(true);
  });

  test.each(invalid)('rejects %j', (element) => {
    expect(RuleElement.safeParse(element).success).toBe(false);
  });
});
