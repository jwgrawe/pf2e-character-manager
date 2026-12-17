import { describe, expect, test } from 'bun:test';

import { RuleElement } from './rule-element';

const EFFECT = '00000000-0000-5000-8000-000000000001';
const SELECTORS = ['strike-damage'];

const valid: Array<object> = [
  { key: 'HitEffect', selectors: SELECTORS, effect: { kind: 'condition', condition: 'off-guard' } },
  {
    key: 'HitEffect',
    selectors: SELECTORS,
    effect: { kind: 'condition', condition: 'frightened', value: 1 },
    duration: { type: 'next-turn-end' },
    save: { statistic: 'will', dc: 20 },
    trigger: 'critical',
  },
  { key: 'HitEffect', selectors: SELECTORS, effect: { kind: 'effect', effect: EFFECT } },
  { key: 'HitEffect', selectors: SELECTORS, effect: { kind: 'speed-penalty', feet: 10 } },
  { key: 'HitEffect', selectors: SELECTORS, effect: { kind: 'attack-penalty', penalty: -1 } },
  { key: 'HitEffect', selectors: SELECTORS, effect: { kind: 'no-step' }, predicate: { nodes: ['x:y'], roots: [0] } },
  { key: 'HitEffect', selectors: SELECTORS, effect: { kind: 'first-square-difficult-terrain' } },
];

describe('HitEffect', () => {
  test.each(valid)('parses %j', (element) => {
    expect(RuleElement.safeParse(element).success).toBe(true);
  });

  test.each([
    ['no effect', { selectors: SELECTORS }],
    ['no selectors', { effect: { kind: 'no-step' } }],
    ['an unknown kind', { selectors: SELECTORS, effect: { kind: 'blind' } }],
    ['a condition that is not a slug', { selectors: SELECTORS, effect: { kind: 'condition', condition: 'Off Guard' } }],
    ['a negative Speed penalty', { selectors: SELECTORS, effect: { kind: 'speed-penalty', feet: -10 } }],
    ['a positive attack penalty', { selectors: SELECTORS, effect: { kind: 'attack-penalty', penalty: 1 } }],
    [
      'an effect named by a compendium UUID',
      { selectors: SELECTORS, effect: { kind: 'effect', effect: 'Compendium.x' } },
    ],
    ['an unknown trigger', { selectors: SELECTORS, effect: { kind: 'no-step' }, trigger: 'miss' }],
    ['a field the kind does not have', { selectors: SELECTORS, effect: { kind: 'no-step', penalty: 5 } }],
  ])('rejects %s', (_name, rest) => {
    expect(RuleElement.safeParse({ key: 'HitEffect', ...rest }).success).toBe(false);
  });
});
