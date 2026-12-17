import { describe, expect, test } from 'bun:test';

import { PredicateFacts } from '@pioneer/rules/predicate';
import { FastHealingType } from '@pioneer/rules/rule-elements';
import { DamageType, HitPoints, RollOption, Size } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES, PLAYER_CORE_PROFICIENCY_BONUS } from '@pioneer/rules/sdk/testing';
import type { RuleJson } from '@pioneer/rules/sdk/testing';

import { StatisticInputsJson } from './statistic-inputs';
import { inPlay } from './testing';
import { gearSize, vitalsInPlay } from './vitals-in-play';
import type { VitalsInPlay } from './vitals-in-play';

const scope = {
  statistics: { definitions: [], proficiencyBonus: PLAYER_CORE_PROFICIENCY_BONUS },
  character: StatisticInputsJson.parse({
    level: 5,
    attributes: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
    ranks: {},
  }),
  size: Size.Medium,
};

const facts = new PredicateFacts([RollOption.parse('self:effect:rage')], CORE_NAMESPACES);

/** The vitals of elements, each `[element, entry]`, in that order. */
function vitalsOf(placed: ReadonlyArray<readonly [RuleJson, string]>): VitalsInPlay {
  const rules = placed.map(([element, entry], rule) => inPlay(element, entry, { rule }));

  return vitalsInPlay({ rules, facts }, scope);
}

describe('vitalsInPlay: recovery', () => {
  test('a FastHealing element gives fast healing with its origin and what switches it off', () => {
    const element = { key: 'FastHealing', value: 5, deactivatedBy: ['fire'] };

    const { recovery } = vitalsOf([[element, 'troll-blood']]);

    expect(recovery).toEqual([
      {
        type: FastHealingType.FastHealing,
        amount: HitPoints.parse(5),
        deactivatedBy: [DamageType.Fire],
        origins: [inPlay(element, 'troll-blood').origin],
      },
    ]);
  });

  test('regeneration and fast healing are kept apart, fast healing first', () => {
    const { recovery } = vitalsOf([
      [{ key: 'FastHealing', value: 10, type: 'regeneration' }, 'a'],
      [{ key: 'FastHealing', value: 3 }, 'b'],
    ]);

    expect(recovery.map(({ type, amount }) => [type, Number(amount)])).toEqual([
      ['fast-healing', 3],
      ['regeneration', 10],
    ]);
  });

  test('of one kind the highest counts and equal ones share their origins', () => {
    const { recovery } = vitalsOf([
      [{ key: 'FastHealing', value: 5 }, 'a'],
      [{ key: 'FastHealing', value: 8 }, 'b'],
      [{ key: 'FastHealing', value: 8 }, 'c'],
    ]);

    expect(recovery).toHaveLength(1);
    expect(Number(recovery[0]?.amount)).toBe(8);
    expect(recovery[0]?.origins).toHaveLength(2);
  });

  test('a formula reads the character, and a value below 1 gives nothing', () => {
    const { recovery } = vitalsOf([
      [{ key: 'FastHealing', value: '@level' }, 'a'],
      [{ key: 'FastHealing', value: 0, type: 'regeneration' }, 'b'],
    ]);

    expect(recovery.map(({ amount }) => Number(amount))).toEqual([5]);
  });

  test('an element whose predicate fails gives nothing', () => {
    const calm = { key: 'FastHealing', value: 5, predicate: { nodes: ['self:effect:calm'], roots: [0] } };
    const raging = { key: 'FastHealing', value: 4, predicate: { nodes: ['self:effect:rage'], roots: [0] } };

    expect(vitalsOf([[calm, 'a']]).recovery).toEqual([]);
    expect(vitalsOf([[raging, 'a']]).recovery.map(({ amount }) => Number(amount))).toEqual([4]);
  });
});

describe('vitalsInPlay: temporary Hit Points', () => {
  test('none without a TempHP element', () => {
    expect(vitalsOf([]).temporaryHitPoints).toBeUndefined();
  });

  test('the highest TempHP counts rather than the sum', () => {
    const { temporaryHitPoints } = vitalsOf([
      [{ key: 'TempHP', value: 5 }, 'a'],
      [{ key: 'TempHP', value: 9 }, 'b'],
    ]);

    expect(Number(temporaryHitPoints?.amount)).toBe(9);
    expect(temporaryHitPoints?.origins).toHaveLength(1);
  });
});

describe('vitalsInPlay: healing bonus', () => {
  test('none without a HealingBonus element', () => {
    expect(vitalsOf([]).healingBonus).toBeUndefined();
  });

  test('the highest HealingBonus counts rather than the sum, and every element that gives it is an origin', () => {
    const { healingBonus } = vitalsOf([
      [{ key: 'HealingBonus', value: 2 }, 'a'],
      [{ key: 'HealingBonus', value: 5 }, 'b'],
      [{ key: 'HealingBonus', value: 5 }, 'c'],
    ]);

    expect(Number(healingBonus?.amount)).toBe(5);
    expect(healingBonus?.origins).toHaveLength(2);
  });

  test('a HealingBonus whose predicate fails gives nothing', () => {
    const calm = { key: 'HealingBonus', value: 2, predicate: { nodes: ['self:effect:calm'], roots: [0] } };

    expect(vitalsOf([[calm, 'a']]).healingBonus).toBeUndefined();
  });
});

describe('vitalsInPlay: a new save against a hostile spell', () => {
  test('none without a TurnStartSave element', () => {
    expect(vitalsOf([]).turnStartSave).toBeUndefined();
  });

  test('every element that gives it is an origin', () => {
    const save = { key: 'TurnStartSave', against: 'hostile-spell' };

    expect(vitalsOf([[save, 'a']]).turnStartSave?.origins).toHaveLength(1);
    expect(
      vitalsOf([
        [save, 'a'],
        [save, 'b'],
      ]).turnStartSave?.origins,
    ).toHaveLength(2);
  });

  test('an element whose predicate fails gives nothing', () => {
    const calm = {
      key: 'TurnStartSave',
      against: 'hostile-spell',
      predicate: { nodes: ['self:effect:calm'], roots: [0] },
    };

    expect(vitalsOf([[calm, 'a']]).turnStartSave).toBeUndefined();
  });
});

describe('gearSize', () => {
  test('is the new size when an element resizes the equipment with it', () => {
    const { size } = vitalsOf([[{ key: 'CreatureSize', value: 'tiny', resizeEquipment: true }, 'a']]);

    expect(gearSize(size)).toBe('tiny');
  });

  test('is none when no element resizes the equipment, the size did not change, or nothing resizes', () => {
    expect(gearSize(vitalsOf([[{ key: 'CreatureSize', value: 'large' }, 'a']]).size)).toBeUndefined();
    expect(
      gearSize(vitalsOf([[{ key: 'CreatureSize', value: 'medium', resizeEquipment: true }, 'a']]).size),
    ).toBeUndefined();
    expect(gearSize(undefined)).toBeUndefined();
  });
});

describe('vitalsInPlay: size', () => {
  test('none without a CreatureSize element', () => {
    expect(vitalsOf([]).size).toBeUndefined();
  });

  test('a named size sets it, with that size’s reach', () => {
    const { size } = vitalsOf([[{ key: 'CreatureSize', value: 'large' }, 'enlarge']]);

    expect(size).toMatchObject({ size: 'large', base: 'medium', reach: 10, resizeEquipment: false });
  });

  test('steps grow and shrink, and growing stops at maximumSize', () => {
    expect(vitalsOf([[{ key: 'CreatureSize', value: 2 }, 'a']]).size?.size).toBe('huge');
    expect(vitalsOf([[{ key: 'CreatureSize', value: -1 }, 'a']]).size?.size).toBe('small');
    expect(vitalsOf([[{ key: 'CreatureSize', value: 3, maximumSize: 'large' }, 'a']]).size?.size).toBe('large');
  });

  test('steps never leave the sizes, and a maximum below the current size does not shrink', () => {
    expect(vitalsOf([[{ key: 'CreatureSize', value: -3 }, 'a']]).size?.size).toBe('tiny');
    expect(vitalsOf([[{ key: 'CreatureSize', value: 1, maximumSize: 'small' }, 'a']]).size?.size).toBe('medium');
  });

  test('a reach overrides or adds to the size’s, and equipment resizing is any element’s', () => {
    const overridden = vitalsOf([[{ key: 'CreatureSize', value: 'large', reach: { override: 15 } }, 'a']]);

    expect(Number(overridden.size?.reach)).toBe(15);

    const { size } = vitalsOf([
      [{ key: 'CreatureSize', value: 'large', reach: { add: 5 } }, 'a'],
      [{ key: 'CreatureSize', value: 1, resizeEquipment: true }, 'b'],
    ]);

    expect(size).toMatchObject({ size: 'huge', reach: 20, resizeEquipment: true });
    expect(size?.origins).toHaveLength(2);
  });

  test('an upgraded reach is at least the feet it names, and a larger reach of the size stays', () => {
    const upgraded = vitalsOf([[{ key: 'CreatureSize', value: 'large', reach: { upgrade: 15 } }, 'a']]);
    const kept = vitalsOf([[{ key: 'CreatureSize', value: 'huge', reach: { upgrade: 10 } }, 'a']]);

    expect(Number(upgraded.size?.reach)).toBe(15);
    expect(Number(kept.size?.reach)).toBe(15);
  });
});

describe('vitalsInPlay: temporary Hit Points events', () => {
  test('a TempHP gives on creation unless its events say not to, and renews at turn start when they say so', () => {
    const both = { key: 'TempHP', value: 10, events: { onCreate: true, onTurnStart: true } };
    const turnStartOnly = { key: 'TempHP', value: 20, events: { onCreate: false, onTurnStart: true } };

    const first = vitalsOf([[both, 'both']]);
    expect(Number(first.temporaryHitPoints?.amount)).toBe(10);
    expect(Number(first.renewedTemporaryHitPoints?.amount)).toBe(10);

    const second = vitalsOf([
      [both, 'both'],
      [turnStartOnly, 'later'],
    ]);

    expect(Number(second.temporaryHitPoints?.amount)).toBe(10);
    expect(Number(second.renewedTemporaryHitPoints?.amount)).toBe(20);
    expect(vitalsOf([[{ key: 'TempHP', value: 5 }, 'plain']]).renewedTemporaryHitPoints).toBeUndefined();
  });
});

describe('vitalsInPlay: lost Hit Points', () => {
  test('LoseHitPoints elements add up what they cost, with their origins', () => {
    const mutagen = { key: 'LoseHitPoints', value: '2 * @level', recoverable: false };
    const sovereignty = { key: 'LoseHitPoints', value: 4 };

    const { lostHitPoints } = vitalsOf([
      [mutagen, 'mutagen'],
      [sovereignty, 'sovereignty'],
    ]);

    expect(lostHitPoints).toEqual({
      lost: HitPoints.parse(14),
      unrecoverable: HitPoints.parse(10),
      origins: [inPlay(mutagen, 'mutagen').origin, inPlay(sovereignty, 'sovereignty').origin],
    });
  });

  test('a loss the item level sets is read against the item, and one with no value costs nothing', () => {
    const byLevel = { key: 'LoseHitPoints', value: '2 * @item.level' };
    const nothing = { key: 'LoseHitPoints', value: 0 };
    const rules = [inPlay(byLevel, 'effect', { itemLevel: 3 }), inPlay(nothing, 'none', { rule: 1 })];

    expect(vitalsInPlay({ rules, facts }, scope).lostHitPoints).toMatchObject({ lost: 6, unrecoverable: 0 });
  });

  test('an element whose predicate fails costs nothing, and without any there is none', () => {
    const calm = { key: 'LoseHitPoints', value: 4, predicate: { nodes: ['self:effect:calm'], roots: [0] } };

    expect(vitalsOf([[calm, 'calm']]).lostHitPoints).toBeUndefined();
    expect(vitalsOf([]).lostHitPoints).toBeUndefined();
  });
});
