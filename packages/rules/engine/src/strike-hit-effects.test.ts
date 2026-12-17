import { describe, expect, test } from 'bun:test';

import { inPlay } from './testing';
import { strikeOf } from './testing/strike-test-fixtures';

describe('Strike hit effects from rule elements', () => {
  const frighten = {
    key: 'HitEffect',
    selectors: ['strike-damage'],
    effect: { kind: 'condition', condition: 'frightened', value: 1 },
    duration: { type: 'next-turn-end' },
    save: { statistic: 'will', dc: 20 },
  };

  test('a HitEffect reaching the damage roll is on the Strike, with its effect, duration, save and origin', () => {
    const effects: ReadonlyArray<unknown> | undefined = strikeOf([[frighten, 'ape']])?.hitEffects;

    expect(effects).toEqual([
      {
        effect: frighten.effect,
        trigger: undefined,
        duration: frighten.duration,
        save: frighten.save,
        origin: inPlay(frighten, 'ape').origin,
      },
    ]);
  });

  test('several HitEffects come through in order', () => {
    const slow = { key: 'HitEffect', selectors: ['strike-damage'], effect: { kind: 'speed-penalty', feet: 10 } };
    const noStep = { key: 'HitEffect', selectors: ['strike-damage'], trigger: 'critical', effect: { kind: 'no-step' } };

    const found = strikeOf([
      [slow, 'wolf'],
      [noStep, 'badger'],
    ])?.hitEffects.map(({ effect, trigger }) => ({ effect, trigger }));

    const effects: ReadonlyArray<unknown> | undefined = found;

    expect(effects).toEqual([
      { effect: slow.effect, trigger: undefined },
      { effect: noStep.effect, trigger: 'critical' },
    ]);
  });

  test('a HitEffect for other rolls, or whose predicate fails, is not on the Strike', () => {
    const elsewhere = { ...frighten, selectors: ['perception'] };
    const calm = { ...frighten, predicate: { nodes: ['self:effect:calm'], roots: [0] } };

    expect(
      strikeOf([
        [elsewhere, 'a'],
        [calm, 'b'],
      ])?.hitEffects,
    ).toEqual([]);
  });
});
