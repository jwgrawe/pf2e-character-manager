import { describe, expect, test } from 'bun:test';

import { RuleElementKey } from '@pioneer/rules/rule-elements';
import { ContentId } from '@pioneer/rules/sdk';

import type { Fields } from './translate-choice-reads';
import { translateRules } from './translate-rules';
import type { RuleTranslation } from './translate-rules';

const ENTRY = ContentId.parse('00000000-0000-5000-8000-000000000000');

function translated(raw: Fields): RuleTranslation {
  return translateRules(ENTRY, [raw], { lang: {}, values: { item: 'Arachnid Harness' } });
}

describe('Resistance, Weakness and Immunity from Foundry', () => {
  test('a resistance to a damage type is a list of one', () => {
    const { rules, untranslated } = translated({ key: RuleElementKey.Resistance, type: 'poison', value: 2 });

    expect(untranslated).toEqual([]);
    // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
    // The wider type lets toEqual take the partial expected literals.
    expect(rules as ReadonlyArray<unknown>).toEqual([{ key: RuleElementKey.Resistance, type: ['poison'], value: 2 }]);
  });

  test('all-damage is the all group, in a list or alone', () => {
    const alone = translated({ key: RuleElementKey.Resistance, type: 'all-damage', value: 20 });
    const listed = translated({ key: RuleElementKey.Resistance, type: ['all-damage'], value: 20 });

    // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
    // The wider type lets toEqual take the partial expected literals.
    expect(alone.rules as ReadonlyArray<unknown>).toEqual([
      { key: RuleElementKey.Resistance, type: ['all'], value: 20 },
    ]);
    expect(listed.rules).toEqual(alone.rules);
  });

  test('a formula value is in Pioneer spelling, and a predicate reads bare roll options', () => {
    const { rules, untranslated } = translated({
      key: RuleElementKey.Weakness,
      predicate: ['bounce-away'],
      type: ['fire', 'cold'],
      value: '@actor.level',
    });

    expect(untranslated).toEqual([]);
    // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
    // The wider type lets toEqual take the partial expected literals.
    expect(rules as ReadonlyArray<unknown>).toEqual([
      {
        key: RuleElementKey.Weakness,
        predicate: ['option:bounce-away'],
        type: ['fire', 'cold'],
        value: '@level',
      },
    ]);
  });

  test('a damage trait as the type is a subject of its own', () => {
    const { rules, untranslated } = translated({ key: RuleElementKey.Resistance, type: 'holy', value: 10 });

    expect(untranslated).toEqual([]);
    // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
    // The wider type lets toEqual take the partial expected literals.
    expect(rules as ReadonlyArray<unknown>).toEqual([{ key: RuleElementKey.Resistance, type: ['holy'], value: 10 }]);
  });

  test('exceptions stand', () => {
    const { rules, untranslated } = translated({
      exceptions: ['adamantine'],
      key: RuleElementKey.Resistance,
      type: 'physical',
      value: 5,
    });

    expect(untranslated).toEqual([]);
    // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
    // The wider type lets toEqual take the partial expected literals.
    expect(rules as ReadonlyArray<unknown>).toEqual([
      { key: RuleElementKey.Resistance, exceptions: ['adamantine'], type: ['physical'], value: 5 },
    ]);
  });

  test('an immunity is a list of what it covers', () => {
    const { rules, untranslated } = translated({ key: RuleElementKey.Immunity, type: 'paralyzed' });

    expect(untranslated).toEqual([]);
    // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
    // The wider type lets toEqual take the partial expected literals.
    expect(rules as ReadonlyArray<unknown>).toEqual([{ key: RuleElementKey.Immunity, type: ['paralyzed'] }]);
  });

  test.each([
    ['a type picked by a ChoiceSet', { type: '{item|flags.system.rulesSelections.resistance}', value: 10 }],
    ['a custom type', { type: 'custom', definition: ['origin:treerazer'], label: 'PF2E.IWR.Custom', value: 5 }],
    ['doubleVs', { type: 'all-damage', value: 5, doubleVs: ['non-magical'] }],
    ['a value read from the actor flags', { type: 'fire', value: '@actor.flags.system.ragingResistance' }],
  ])('%s has no Pioneer meaning yet, so the element is kept for the backlog', (_case, extra) => {
    const raw = { key: RuleElementKey.Resistance, ...extra };

    expect(translated(raw).untranslated).toEqual([{ entry: ENTRY, key: RuleElementKey.Resistance, raw }]);
  });

  test.each([
    [RuleElementKey.Immunity, { type: 'bleed', mode: 'remove' }],
    [RuleElementKey.Weakness, { type: 'slashing', value: 0, mode: 'remove' }],
    [RuleElementKey.Resistance, { type: 'physical', value: 0, mode: 'remove' }],
  ])('%s with mode remove is kept for the backlog, as no defence can be taken away yet', (key, extra) => {
    const raw = { key, ...extra };

    expect(translated(raw).untranslated).toEqual([{ entry: ENTRY, key, raw }]);
  });

  test('an exception given as a custom definition is kept for the backlog', () => {
    const raw = {
      key: RuleElementKey.Resistance,
      type: 'physical',
      value: 2,
      exceptions: [{ definition: ['damage:material:bronze'], label: 'PF2E.IWR.Custom.Bronze' }],
    };

    expect(translated(raw).untranslated).toEqual([{ entry: ENTRY, key: RuleElementKey.Resistance, raw }]);
  });

  test('a value read from a condition is kept for the backlog', () => {
    const raw = {
      key: RuleElementKey.Weakness,
      type: 'fire',
      value: 'ternary(gte(@actor.conditions.cursebound.value,3),(5 + @actor.level),2)',
    };

    expect(translated(raw).untranslated).toEqual([{ entry: ENTRY, key: RuleElementKey.Weakness, raw }]);
  });

  test('an immunity with exceptions is kept for the backlog, as an immunity has no room for them', () => {
    const raw = { key: RuleElementKey.Immunity, type: 'fire', exceptions: ['magical'] };

    expect(translated(raw).untranslated).toEqual([{ entry: ENTRY, key: RuleElementKey.Immunity, raw }]);
  });
});
