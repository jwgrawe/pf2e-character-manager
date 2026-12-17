import { describe, expect, test } from 'bun:test';

import { ContentId, Selector, SpellRank } from '@pioneer/rules/sdk';
import { predicateTable } from '@pioneer/rules/sdk/testing';

import { EffectChange, EffectMode, EffectStatusKind } from './effect-line';
import { summariseEffects } from './effect-summary';
import { ruleIdOf } from './rule-in-play';
import { change, flatModifier, inPlay } from './testing';
import { entryOf, IN_FOREST, RAISED, scopeOf, summary } from './testing/effect-summary-helpers';

const DARKVISION = ContentId.parse('67979b6a-4b24-5be5-b7ea-94783c497bcb');

describe('summariseEffects', () => {
  test('a bonus is a line with its statistic, type, value and that it applies', () => {
    const element = flatModifier('item', 1, ['perception']);
    const lines = summary(['lens', [element]], [['lens', [element]]], EffectMode.Applying);
    expect(lines).toMatchObject([
      {
        change: EffectChange.Bonus,
        selector: Selector.parse('perception'),
        type: 'item',
        value: 1,
        status: { kind: EffectStatusKind.Applied },
      },
    ]);
  });

  test('a negative value is a penalty', () => {
    const element = flatModifier('status', -2, ['perception']);
    const lines = summary(['dazzle', [element]], [['dazzle', [element]]], EffectMode.Applying);
    expect(lines).toMatchObject([{ change: EffectChange.Penalty, type: 'status', value: -2 }]);
  });

  test('a bonus a better one of its type beats is suppressed by it', () => {
    const weak = flatModifier('item', 1, ['perception']);
    const strong = flatModifier('item', 2, ['perception']);

    const lines = summary(
      ['weak', [weak]],
      [
        ['weak', [weak]],
        ['strong', [strong]],
      ],
      EffectMode.Applying,
    );

    expect(lines).toMatchObject([
      {
        change: EffectChange.Bonus,
        status: { kind: EffectStatusKind.Suppressed, by: ruleIdOf(inPlay(strong, 'strong')) },
      },
    ]);
  });

  test('a bonus whose predicate depends on the situation is conditional', () => {
    const element = { ...flatModifier('circumstance', 1, ['perception']), predicate: predicateTable([IN_FOREST]) };
    const lines = summary(['stance', [element]], [['stance', [element]]], EffectMode.Applying);
    expect(lines).toMatchObject([{ change: EffectChange.Bonus, status: { kind: EffectStatusKind.Conditional } }]);
  });

  test('a bonus whose predicate fails is inactive', () => {
    const element = { ...flatModifier('circumstance', 1, ['perception']), predicate: predicateTable([RAISED]) };
    const lines = summary(['stance', [element]], [['stance', [element]]], EffectMode.Applying);
    expect(lines).toMatchObject([{ change: EffectChange.Bonus, status: { kind: EffectStatusKind.Inactive } }]);
  });

  test('a Change is a set line with the value it replaced and the one it left', () => {
    const element = change('perception', 'override', 30);
    const lines = summary(['oracle', [element]], [['oracle', [element]]], EffectMode.Applying);
    expect(lines).toMatchObject([{ change: EffectChange.Set, mode: 'override', value: 30, replaced: 10, result: 30 }]);
  });

  test('a resistance, a weakness and an immunity are lines of their own', () => {
    const elements = [
      { key: 'Resistance', type: ['fire'], value: 5 },
      { key: 'Weakness', type: ['cold'], value: 3 },
      { key: 'Immunity', type: ['poison'] },
    ];

    const lines = summary(['hide', elements], [['hide', elements]], EffectMode.Applying);
    expect(lines).toMatchObject([
      { change: EffectChange.Resistance, damage: 'fire', value: 5 },
      { change: EffectChange.Weakness, damage: 'cold', value: 3 },
      { change: EffectChange.Immunity, immunity: 'poison' },
    ]);
  });

  test('a Sense is a line with its acuity, and precise when the element says none', () => {
    const element = { key: 'Sense', sense: DARKVISION };
    const lines = summary(['eyes', [element]], [['eyes', [element]]], EffectMode.Applying);
    expect(lines).toMatchObject([
      { change: EffectChange.Sense, sense: DARKVISION, acuity: 'precise', status: { kind: EffectStatusKind.Applied } },
    ]);
  });

  test('TempHP and FastHealing are lines with their amount', () => {
    const elements = [
      { key: 'TempHP', value: 10 },
      { key: 'FastHealing', value: 5, deactivatedBy: ['fire'] },
      { key: 'FastHealing', value: 15, type: 'regeneration' },
    ];

    const lines = summary(['troll', elements], [['troll', elements]], EffectMode.Applying);
    expect(lines).toMatchObject([
      { change: EffectChange.TempHp, amount: 10, status: { kind: EffectStatusKind.Applied } },
      { change: EffectChange.Recovery, type: 'fast-healing', amount: 5, deactivatedBy: ['fire'] },
      { change: EffectChange.Recovery, type: 'regeneration', amount: 15, deactivatedBy: [] },
    ]);
  });

  test('temporary Hit Points a larger amount beats are suppressed by it', () => {
    const weak = { key: 'TempHP', value: 5 };
    const strong = { key: 'TempHP', value: 9 };

    const lines = summary(
      ['weak', [weak]],
      [
        ['weak', [weak]],
        ['strong', [strong]],
      ],
      EffectMode.Applying,
    );

    expect(lines).toMatchObject([{ change: EffectChange.TempHp, status: { kind: EffectStatusKind.Suppressed } }]);
  });

  test('fast healing a larger one of its kind beats is suppressed; another kind, or an equal amount, is not', () => {
    const weak = { key: 'FastHealing', value: 5 };
    const strong = { key: 'FastHealing', value: 9 };
    const regeneration = { key: 'FastHealing', value: 15, type: 'regeneration' };

    const beaten = summary(
      ['weak', [weak]],
      [
        ['weak', [weak]],
        ['strong', [strong]],
      ],
      EffectMode.Applying,
    );

    const apart = summary(
      ['weak', [weak]],
      [
        ['weak', [weak]],
        ['regen', [regeneration]],
      ],
      EffectMode.Applying,
    );

    const equal = summary(
      ['weak', [weak]],
      [
        ['weak', [weak]],
        ['same', [weak]],
      ],
      EffectMode.Applying,
    );

    expect(beaten).toMatchObject([{ status: { kind: EffectStatusKind.Suppressed } }]);
    expect(apart).toMatchObject([{ status: { kind: EffectStatusKind.Applied } }]);
    expect(equal).toMatchObject([{ status: { kind: EffectStatusKind.Applied } }]);
  });

  test('an amount whose formula has no value is a line without one', () => {
    const elements = [
      { key: 'TempHP', value: 0 },
      { key: 'FastHealing', value: 0 },
    ];

    const lines = summary(['odd', elements], [['odd', elements]], EffectMode.Applying);
    expect(lines).toMatchObject([
      { change: EffectChange.TempHp, amount: undefined, status: { kind: EffectStatusKind.Applied } },
      { change: EffectChange.Recovery, amount: undefined, status: { kind: EffectStatusKind.Applied } },
    ]);
  });

  test('a trait an element both adds and removes is only removed', () => {
    const element = { key: 'ActorTraits', add: ['holy', 'fey'], remove: ['holy'] };
    const lines = summary(['odd', [element]], [['odd', [element]]], EffectMode.Applying);
    expect(lines).toMatchObject([{ change: EffectChange.ActorTraits, added: ['fey'], removed: ['holy'] }]);
  });

  test('would-apply words temporary Hit Points for an entry not in play', () => {
    const element = { key: 'TempHP', value: 8 };
    const lines = summary(['aid', [element]], [], EffectMode.WouldApply);
    expect(lines).toMatchObject([
      { change: EffectChange.TempHp, amount: 8, status: { kind: EffectStatusKind.Applied } },
    ]);
  });

  test('fast healing whose predicate depends on the situation is conditional, and one that fails has no line', () => {
    const unknown = { key: 'FastHealing', value: 5, predicate: predicateTable([IN_FOREST]) };
    const fails = { key: 'FastHealing', value: 5, predicate: predicateTable([RAISED]) };
    const lines = summary(['troll', [unknown, fails]], [['troll', [unknown, fails]]], EffectMode.Applying);
    expect(lines).toMatchObject([{ change: EffectChange.Recovery, status: { kind: EffectStatusKind.Conditional } }]);
    expect(lines).toHaveLength(1);
  });

  test('CreatureSize is a line, to a named size or by steps', () => {
    const elements = [
      { key: 'CreatureSize', value: 'large' },
      { key: 'CreatureSize', value: 2, maximumSize: 'huge' },
      { key: 'CreatureSize', value: -1 },
    ];

    const lines = summary(['enlarge', elements], [['enlarge', elements]], EffectMode.Applying);
    expect(lines).toMatchObject([
      { change: EffectChange.Size, to: 'large' },
      { change: EffectChange.Size, to: 2, maximumSize: 'huge' },
      { change: EffectChange.Size, to: -1 },
    ]);
  });

  test('ActorTraits is a line with the traits it gives and takes', () => {
    const element = { key: 'ActorTraits', add: ['holy'], remove: ['unholy'] };
    const lines = summary(['cleric', [element]], [['cleric', [element]]], EffectMode.Applying);
    expect(lines).toMatchObject([{ change: EffectChange.ActorTraits, added: ['holy'], removed: ['unholy'] }]);
  });

  test('a BattleForm is a line, naming the size it gives', () => {
    const element = { key: 'BattleForm', form: { size: 'large' } };
    const lines = summary(['giant', [element]], [['giant', [element]]], EffectMode.Applying);
    expect(lines).toMatchObject([{ change: EffectChange.BattleForm, size: 'large' }]);
  });

  test('a rule element the summary does not cover is said so', () => {
    const element = { key: 'RollOption', option: 'self:watching' };
    const lines = summary(['guard', [element]], [['guard', [element]]], EffectMode.Applying);
    expect(lines).toMatchObject([{ change: EffectChange.NotSummarised, element: 'RollOption' }]);
  });

  test('applying has no lines for an entry that is not in play', () => {
    const element = flatModifier('item', 1, ['perception']);
    expect(summary(['lens', [element]], [], EffectMode.Applying)).toStrictEqual([]);
  });

  test('would-apply shows the lines an entry not in play would give', () => {
    const element = flatModifier('item', 1, ['perception']);
    const lines = summary(['lens', [element]], [], EffectMode.WouldApply);
    expect(lines).toMatchObject([{ change: EffectChange.Bonus, value: 1, status: { kind: EffectStatusKind.Applied } }]);
  });

  test('would-apply shows a bonus suppressed when a better one is already in play', () => {
    const weak = flatModifier('item', 1, ['perception']);
    const strong = flatModifier('item', 2, ['perception']);
    const lines = summary(['weak', [weak]], [['strong', [strong]]], EffectMode.WouldApply);
    expect(lines).toMatchObject([{ status: { kind: EffectStatusKind.Suppressed } }]);
  });

  test('would-apply for an entry already in play equals applying', () => {
    const elements = [flatModifier('item', 1, ['perception']), { key: 'Resistance', type: ['fire'], value: 5 }];
    const others = [['lens', elements]] as const;
    expect(summary(['lens', elements], others, EffectMode.WouldApply)).toStrictEqual(
      summary(['lens', elements], others, EffectMode.Applying),
    );
  });

  test.each([
    [3, 1],
    [5, 2],
    [7, 3],
  ])('a spell cast at rank %i reads @item.level as that rank when it would apply', (rank, expected) => {
    const element = flatModifier('status', 'floor(@item.level / 2)', ['perception']);
    const entry = { ...entryOf('heroism', [element]), rank: SpellRank.parse(rank) };
    const lines = summariseEffects(scopeOf([]), entry, EffectMode.WouldApply);
    expect(lines).toMatchObject([{ change: EffectChange.Bonus, value: expected }]);
  });
});
