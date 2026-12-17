import { describe, expect, test } from 'bun:test';

import type { RuleInPlay } from '@pioneer/rules/engine';
import { flatModifier, inPlay } from '@pioneer/rules/engine/testing';
import { PredicateFacts } from '@pioneer/rules/predicate';
import { HitPoints, RollOption } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES, predicateTable } from '@pioneer/rules/sdk/testing';
import type { JsonValue } from '@pioneer/rules/sdk/testing';

import { handsFreeOptions, hitPercentOptions, readsHitPercent, withHitPercent } from './character-state-options';
import { Hands } from './item-carry';
import type { Carried } from './item-carry';
import { HitPointsStateSchema } from './play-state';
import type { HitPointsState } from './play-state';

const held = (hands: number): Carried => ({ carry: { state: 'held', hands: Hands.parse(hands) } });
const stowed: Carried = { carry: { state: 'stowed' } };

const damaged = (damage: number): HitPointsState => HitPointsStateSchema.parse({ damage, temp: 0 });

const strings = (options: ReadonlyArray<RollOption>): ReadonlyArray<string> => options;

const handsFree = (...items: ReadonlyArray<Carried>): ReadonlyArray<string> => strings(handsFreeOptions(items));

const percentLeft = (damage: number, max: number): ReadonlyArray<string> =>
  strings(hitPercentOptions(damaged(damage), HitPoints.parse(max)));

const reading = (predicate: ReadonlyArray<JsonValue>): RuleInPlay =>
  inPlay({ ...flatModifier('status', 2, ['damage']), predicate: predicateTable(predicate) }, 'desperate-wrath');

describe('handsFreeOptions', () => {
  test('two free hands when nothing is held', () => {
    expect(handsFree(stowed)).toStrictEqual(['hands-free:2', 'option:hands-free:2']);
  });

  test('one free hand with a one-handed item held', () => {
    expect(handsFree(held(1), stowed)).toStrictEqual(['hands-free:1', 'option:hands-free:1']);
  });

  test('no free hand with a two-handed item held', () => {
    expect(handsFree(held(2))).toStrictEqual(['hands-free:0', 'option:hands-free:0']);
  });

  test('never below none, even holding more than two hands', () => {
    expect(handsFree(held(2), held(1))).toStrictEqual(['hands-free:0', 'option:hands-free:0']);
  });

  test('a predicate reads the count both ways', () => {
    const facts = new PredicateFacts(handsFreeOptions([held(1)]), CORE_NAMESPACES);
    expect(facts.has(RollOption.parse('hands-free:1'))).toBe(true);
    expect(facts.has(RollOption.parse('hands-free:0'))).toBe(false);
  });
});

describe('hitPercentOptions', () => {
  test('whole percent of the maximum, rounded down', () => {
    expect(percentLeft(0, 30)).toStrictEqual(['option:hp-percent:100']);
    expect(percentLeft(10, 30)).toStrictEqual(['option:hp-percent:66']);
    expect(percentLeft(30, 30)).toStrictEqual(['option:hp-percent:0']);
  });

  test('never 0 while any Hit Points are left, and 0 at or past the maximum in damage', () => {
    expect(percentLeft(199, 200)).toStrictEqual(['option:hp-percent:1']);
    expect(percentLeft(45, 30)).toStrictEqual(['option:hp-percent:0']);
  });

  test('temporary Hit Points do not count toward the percent', () => {
    const state = HitPointsStateSchema.parse({ damage: 15, temp: 10 });
    const options = hitPercentOptions(state, HitPoints.parse(30));
    expect(strings(options)).toStrictEqual(['option:hp-percent:50']);
  });

  test('none without a maximum', () => {
    expect(hitPercentOptions(damaged(0), HitPoints.parse(0))).toStrictEqual([]);
  });
});

describe('withHitPercent', () => {
  const rules = {
    rules: [reading([{ lt: ['option:hp-percent', 50] }])],
    facts: new PredicateFacts([], CORE_NAMESPACES),
  };

  const unrelated = { rules: [reading(['self:trait:human'])], facts: new PredicateFacts([], CORE_NAMESPACES) };

  test('sets the percent when a rule reads it', () => {
    const set = withHitPercent(rules, damaged(20), () => HitPoints.parse(40));
    expect(set.facts.has(RollOption.parse('option:hp-percent:50'))).toBe(true);
  });

  test('derives no maximum when no rule reads it', () => {
    let derived = false;

    withHitPercent(unrelated, damaged(20), () => {
      derived = true;

      return HitPoints.parse(40);
    });

    expect(derived).toBe(false);
    expect(readsHitPercent(unrelated.rules)).toBe(false);
  });

  test('leaves the facts as they were without a maximum', () => {
    expect(withHitPercent(rules, damaged(20), () => undefined)).toBe(rules);
  });
});
