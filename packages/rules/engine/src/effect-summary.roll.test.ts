import { describe, expect, test } from 'bun:test';

import { predicateTable } from '@pioneer/rules/sdk/testing';

import { EffectChange, EffectMode, EffectStatusKind } from './effect-line';
import { IN_FOREST, lineOf, RAISED, summary } from './testing/effect-summary-helpers';

describe('summariseEffects roll elements', () => {
  const NOTE_TEXT = [{ type: 'paragraph', content: [{ type: 'text', text: 'The target is dazzled.' }] }];

  test('a Note is a line with its targets, title and outcomes', () => {
    const element = {
      key: 'Note',
      selectors: ['strike-damage'],
      title: 'Flare',
      text: NOTE_TEXT,
      outcome: ['success'],
    };

    expect(lineOf(element)).toMatchObject([
      {
        change: EffectChange.Note,
        targets: ['strike-damage'],
        title: 'Flare',
        outcome: ['success'],
        status: { kind: EffectStatusKind.Applied },
      },
    ]);
  });

  test('a DamageDice with a die adds that many dice of it', () => {
    const element = {
      key: 'DamageDice',
      selectors: ['strike-damage'],
      diceNumber: 2,
      dieSize: 'd6',
      damageType: 'fire',
    };

    expect(lineOf(element)).toMatchObject([
      { change: EffectChange.DamageDice, dice: 2, die: 'd6', damageType: 'fire', critical: false },
    ]);
  });

  test('a DamageDice formula is read against the character', () => {
    const element = { key: 'DamageDice', selectors: ['strike-damage'], diceNumber: '@level', dieSize: 'd6' };
    expect(lineOf(element)).toMatchObject([{ change: EffectChange.DamageDice, dice: 1 }]);
  });

  test('a DamageDice formula that fails is a failed line', () => {
    const element = { key: 'DamageDice', selectors: ['strike-damage'], diceNumber: '1 / 0', dieSize: 'd6' };
    expect(lineOf(element)).toMatchObject([
      { change: EffectChange.DamageDice, dice: undefined, status: { kind: EffectStatusKind.Failed } },
    ]);
  });

  test('a DamageDice formula past the most dice a count holds is a failed line', () => {
    const element = { key: 'DamageDice', selectors: ['strike-damage'], diceNumber: '@level * 99999', dieSize: 'd6' };
    expect(lineOf(element)).toMatchObject([
      { change: EffectChange.DamageDice, dice: undefined, status: { kind: EffectStatusKind.Failed } },
    ]);
  });

  test('a DamageDice with no die retypes the dice already there', () => {
    const element = { key: 'DamageDice', selectors: ['strike-damage'], override: { damageType: 'cold' } };
    expect(lineOf(element)).toMatchObject([{ change: EffectChange.DamageDice, die: undefined, retype: 'cold' }]);
  });

  test('an AdjustDegreeOfSuccess is a line with its adjustment', () => {
    const element = {
      key: 'AdjustDegreeOfSuccess',
      selectors: ['saving-throw'],
      adjustment: { success: 'one-degree-better' },
      checkType: 'save',
    };

    expect(lineOf(element)).toMatchObject([
      { change: EffectChange.DegreeAdjustment, adjustment: { success: 'one-degree-better' }, checkType: 'save' },
    ]);
  });

  test('a RollTwice is a line with which roll it keeps', () => {
    const element = { key: 'RollTwice', selectors: ['skill-check'], keep: 'higher' };
    expect(lineOf(element)).toMatchObject([
      { change: EffectChange.RollTwice, targets: ['skill-check'], keep: 'higher' },
    ]);
  });

  test('a DamageAlteration of the dice number reads its value', () => {
    const element = {
      key: 'DamageAlteration',
      selectors: ['strike-damage'],
      property: 'dice-number',
      mode: 'add',
      value: 1,
    };

    expect(lineOf(element)).toMatchObject([
      { change: EffectChange.DamageAlteration, alteration: { property: 'dice-number', mode: 'add', value: 1 } },
    ]);
  });

  test('a DamageAlteration whose formula fails is a failed line', () => {
    const element = {
      key: 'DamageAlteration',
      selectors: ['strike-damage'],
      property: 'dice-number',
      mode: 'add',
      value: '1 / 0',
    };

    expect(lineOf(element)).toMatchObject([
      {
        change: EffectChange.DamageAlteration,
        alteration: { value: undefined },
        status: { kind: EffectStatusKind.Failed },
      },
    ]);
  });

  test('a DamageAlteration of the damage type names the type', () => {
    const element = {
      key: 'DamageAlteration',
      selectors: ['strike-damage'],
      property: 'damage-type',
      mode: 'override',
      value: 'fire',
    };

    expect(lineOf(element)).toMatchObject([
      { change: EffectChange.DamageAlteration, alteration: { property: 'damage-type', value: 'fire' } },
    ]);
  });

  test.each([
    [{}, 'group'],
    [{ grievous: true }, 'grievous'],
    [{ etched: true }, 'etched'],
    [{ alternate: true }, 'alternate'],
  ])('a CriticalSpecialization %j is the %s kind', (flags, kind) => {
    const element = { key: 'CriticalSpecialization', ...flags };
    expect(lineOf(element)).toMatchObject([{ change: EffectChange.CriticalSpecialization, kind }]);
  });

  test('a roll element whose predicate depends on the situation is conditional', () => {
    const element = {
      key: 'RollTwice',
      selectors: ['skill-check'],
      keep: 'lower',
      predicate: predicateTable([IN_FOREST]),
    };

    expect(lineOf(element)).toMatchObject([
      { change: EffectChange.RollTwice, status: { kind: EffectStatusKind.Conditional } },
    ]);
  });

  test('a roll element whose predicate fails gives no line', () => {
    const element = {
      key: 'RollTwice',
      selectors: ['skill-check'],
      keep: 'lower',
      predicate: predicateTable([RAISED]),
    };

    expect(lineOf(element)).toStrictEqual([]);
  });

  test('a critical specialization whose predicate names the weapon is conditional, not dropped', () => {
    const element = { key: 'CriticalSpecialization', predicate: { nodes: ['item:group:sword'], roots: [0] } };
    expect(lineOf(element)).toMatchObject([
      { change: EffectChange.CriticalSpecialization, status: { kind: EffectStatusKind.Conditional } },
    ]);
  });

  test('would-apply words them for an entry not in play', () => {
    const element = { key: 'RollTwice', selectors: ['skill-check'], keep: 'higher' };
    expect(summary(['gear', [element]], [], EffectMode.WouldApply)).toMatchObject([{ change: EffectChange.RollTwice }]);
  });
});
