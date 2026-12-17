import { describe, expect, test } from 'bun:test';

import type { RuleJson } from '@pioneer/rules/sdk/testing';

import { ruleIdOf } from './rule-in-play';
import { inPlay } from './testing';
import { LONGSWORD, strikeOf } from './testing/strike-test-fixtures';

const AGILE = { ...LONGSWORD, slug: 'dagger', traits: ['agile'] };

type Placed = ReadonlyArray<readonly [RuleJson, string, string?]>;

/** The penalty on a Strike's second and third attacks, as plain numbers. */
function steps(placed: Placed, weapon: { readonly slug: string } = LONGSWORD): ReadonlyArray<number> {
  const map = strikeOf(placed, weapon)?.map;

  return map === undefined ? [] : [map.second, map.third];
}

describe('Strike multiple attack penalty from rule elements', () => {
  const flurry = { key: 'MultipleAttackPenalty', selectors: ['attack'], value: -3 };

  test('without an element a weapon takes -5 and -10, an agile one -4 and -8', () => {
    expect(steps([])).toEqual([-5, -10]);
    expect(steps([], AGILE)).toEqual([-4, -8]);
  });

  test('an element reaching the attack roll gives its step, and the third takes twice as much', () => {
    expect(steps([[flurry, 'flurry']])).toEqual([-3, -6]);
    expect(steps([[{ ...flurry, value: -2 }, 'flurry']], AGILE)).toEqual([-2, -4]);
  });

  test('the best step of several applies, and one worse than the weapon gives nothing', () => {
    const better = { ...flurry, value: -1 };

    expect(
      steps([
        [flurry, 'a'],
        [better, 'b'],
      ]),
    ).toEqual([-1, -2]);

    expect(steps([[{ ...flurry, value: -7 }, 'worse']])).toEqual([-5, -10]);
  });

  test('one for other rolls, or whose predicate fails, gives nothing', () => {
    const elsewhere = { ...flurry, selectors: ['perception'] };
    const calm = { ...flurry, predicate: { nodes: ['self:effect:calm'], roots: [0] } };

    expect(steps([[elsewhere, 'a']])).toEqual([-5, -10]);
    expect(steps([[calm, 'b']])).toEqual([-5, -10]);
  });

  test('one that depends on the situation is conditional until a roll claims it', () => {
    const hunting = { ...flurry, predicate: { nodes: ['target:mark:hunted-prey'], roots: [0] } };

    expect(steps([[hunting, 'hunters-edge']])).toEqual([-5, -10]);
    expect(strikeOf([[hunting, 'hunters-edge']])?.conditional).toEqual([ruleIdOf(inPlay(hunting, 'hunters-edge'))]);
  });
});
