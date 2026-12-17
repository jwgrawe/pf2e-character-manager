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

describe('BaseSpeed from Foundry', () => {
  test.each(['land', 'burrow', 'climb', 'fly', 'swim'])('a %s speed upgrades its statistic', (movement) => {
    const { rules, untranslated } = translated({ key: 'BaseSpeed', selector: movement, value: 30 });

    expect(untranslated).toEqual([]);
    // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
    // The wider type lets toEqual take the partial expected literals.
    expect(rules as ReadonlyArray<unknown>).toEqual([
      { key: RuleElementKey.Change, selector: `speed:${movement}`, mode: 'upgrade', value: 30 },
    ]);
  });

  test('a predicate and a formula value carry over', () => {
    const { rules, untranslated } = translated({
      key: 'BaseSpeed',
      selector: 'fly',
      predicate: ['self:effect:enter-spirit-trance'],
      value: '@actor.level + 10',
    });

    expect(untranslated).toEqual([]);
    expect(rules).toHaveLength(1);
  });

  test('a selector built from a pick is kept for the backlog', () => {
    const { rules, untranslated } = translated({
      key: 'BaseSpeed',
      selector: '{item|flags.system.rulesSelections.speed}',
      value: 25,
    });

    expect(rules).toEqual([]);
    expect(untranslated).toHaveLength(1);
  });
});

describe('BaseSpeed spelled the other ways Foundry does', () => {
  test.each(['land', 'fly', 'swim', 'climb', 'burrow'])('the selector %s-speed is the %s speed', (movement) => {
    const { rules, untranslated } = translated({ key: 'BaseSpeed', selector: `${movement}-speed`, value: 25 });

    expect(untranslated).toEqual([]);
    // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
    // The wider type lets toEqual take the partial expected literals.
    expect(rules as ReadonlyArray<unknown>).toEqual([
      { key: RuleElementKey.Change, selector: `speed:${movement}`, mode: 'upgrade', value: 25 },
    ]);
  });

  test('a forced speed overrides the statistic, and the slug is dropped', () => {
    const { rules, untranslated } = translated({
      force: true,
      key: 'BaseSpeed',
      predicate: ['change-shape:animal'],
      selector: 'land',
      slug: 'animal-fleetness',
      value: 20,
    });

    expect(untranslated).toEqual([]);
    // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
    // The wider type lets toEqual take the partial expected literals.
    expect(rules as ReadonlyArray<unknown>).toEqual([
      {
        key: RuleElementKey.Change,
        selector: 'speed:land',
        mode: 'override',
        predicate: ['change-shape:animal'],
        value: 20,
      },
    ]);
  });

  test('a speed read from another movement speed of the character carries over', () => {
    const { rules, untranslated } = translated({
      key: 'BaseSpeed',
      selector: 'land',
      value: 'min(20,@actor.system.movement.speeds.swim.value)',
    });

    expect(untranslated).toEqual([]);
    expect(rules).toMatchObject([{ value: 'min(20, @stat.speed.swim)' }]);
  });
});

describe('BaseSpeed that reads the land speed', () => {
  test('a fly speed equal to the land speed reads the land statistic', () => {
    const { rules, untranslated } = translated({
      key: 'BaseSpeed',
      predicate: ['animal-feature:wings'],
      selector: 'fly',
      value: '@actor.system.movement.speeds.land.value',
    });

    expect(untranslated).toEqual([]);
    // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
    // The wider type lets toEqual take the partial expected literals.
    expect(rules as ReadonlyArray<unknown>).toEqual([
      {
        key: RuleElementKey.Change,
        selector: 'speed:fly',
        mode: 'upgrade',
        predicate: ['animal-feature:wings'],
        value: '@stat.speed.land',
      },
    ]);
  });
});
