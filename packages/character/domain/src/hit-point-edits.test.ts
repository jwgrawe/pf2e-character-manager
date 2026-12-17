import { describe, expect, test } from 'bun:test';

import { HitPoints } from '@pioneer/rules/sdk';

import { afterHitPointLoss, afterMaximumRise, currentHitPoints } from './hit-point-edits';
import { FRESH_PLAY } from './play-state';

const hp = (value: number): HitPoints => HitPoints.parse(value);
const MAX = hp(30);
const NOTHING = { lost: hp(0), unrecoverable: hp(0) };

const hurt = (damage: number, temp = 0): typeof FRESH_PLAY => ({
  ...FRESH_PLAY,
  hp: { damage: hp(damage), temp: hp(temp) },
});

describe('afterMaximumRise', () => {
  test('a rise in the maximum is not given back as current Hit Points', () => {
    const after = afterMaximumRise(hurt(4, 2), { before: hp(24), after: hp(30) });

    expect(after.hp).toEqual({ damage: hp(10), temp: hp(2) });
    expect(currentHitPoints(after.hp, hp(30))).toBe(currentHitPoints(hurt(4).hp, hp(24)));
  });

  test('a maximum that fell or stayed leaves the damage alone', () => {
    const play = hurt(4);

    expect(afterMaximumRise(play, { before: hp(30), after: hp(30) })).toBe(play);
    expect(afterMaximumRise(play, { before: hp(30), after: hp(24) })).toBe(play);
  });
});

describe('afterHitPointLoss', () => {
  test('a new loss is damage that leaves temporary Hit Points and the death track alone', () => {
    const lost = { lost: hp(8), unrecoverable: hp(0) };

    const after = afterHitPointLoss(hurt(3, 5), { before: NOTHING, after: lost }, MAX);

    expect(after.hp).toEqual({ damage: hp(11), temp: hp(5) });
    expect(after.dying).toBe(FRESH_PLAY.dying);
  });

  test('a loss already counted is not taken twice, and one that ended gives nothing back', () => {
    const lost = { lost: hp(8), unrecoverable: hp(0) };

    expect(afterHitPointLoss(hurt(8), { before: lost, after: lost }, MAX).hp.damage).toBe(hp(8));
    expect(afterHitPointLoss(hurt(8), { before: lost, after: NOTHING }, MAX).hp.damage).toBe(hp(8));
  });

  test('damage is kept at what is not recoverable, and the loss stays within the maximum', () => {
    const stuck = { lost: hp(6), unrecoverable: hp(6) };

    expect(afterHitPointLoss(hurt(0), { before: stuck, after: stuck }, MAX).hp.damage).toBe(hp(6));
    expect(
      afterHitPointLoss(hurt(28), { before: NOTHING, after: { lost: hp(9), unrecoverable: hp(0) } }, MAX).hp.damage,
    ).toBe(MAX);
  });
});
