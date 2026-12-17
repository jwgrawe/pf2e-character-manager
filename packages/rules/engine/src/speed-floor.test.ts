import { FormulaValue } from '@pioneer/rules/formula';
import { describe, expect, test } from 'bun:test';

import { SpeedFloorKind } from './speed-floor';
import { change, flatModifier, inPlay } from './testing';
import { totalOf, valued } from './testing/battle-form-fixtures';

const LAND = 'speed:land';
const FLY = 'speed:fly';

/** A penalty of `feet` to every Speed, as armour or encumbered gives one. */
const penalty = (feet: number) => inPlay(flatModifier('untyped', -feet, [LAND, FLY]), 'armor');

describe('E15: Speeds within the Speed rules', () => {
  test('a Speed the character lacks (base 0) stays 0 under a penalty to every Speed, not -5', () => {
    const fly = valued([penalty(5)], FLY);

    expect(Number(fly.total)).toBe(0);
    expect(fly.speedFloor).toEqual({ kind: SpeedFloorKind.None, was: FormulaValue.parse(-5) });
  });

  test('nor does a bonus to every Speed give it one', () => {
    expect(totalOf([inPlay(flatModifier('status', 10, [LAND, FLY]), 'haste')], FLY)).toBe(0);
  });

  test('a Speed the character has takes the penalty, down to 5 feet', () => {
    expect(totalOf([penalty(10)], LAND)).toBe(15);

    const land = valued([penalty(25)], LAND);
    expect(Number(land.total)).toBe(5);
    expect(land.speedFloor).toEqual({ kind: SpeedFloorKind.Least, was: FormulaValue.parse(0) });
  });

  test('a fly Speed something gives takes the penalty like any other', () => {
    expect(totalOf([inPlay(change(FLY, 'upgrade', 20), 'wings'), penalty(5)], FLY)).toBe(15);
  });

  test('a Speed set to 0 (immobilized) stays 0: the floor reads the base, not a total pinned by a set override', () => {
    expect(totalOf([inPlay(change(LAND, 'override', 0), 'immobilized'), penalty(5)], LAND)).toBe(0);
  });

  test('nothing changes a Speed within the rules', () => {
    expect(valued([], LAND).speedFloor).toBeUndefined();
  });
});
