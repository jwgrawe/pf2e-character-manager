import { describe, expect, test } from 'bun:test';

import { PredicateFacts } from '@pioneer/rules/predicate';
import { Feet, Level, Size } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES } from '@pioneer/rules/sdk/testing';
import type { RuleJson } from '@pioneer/rules/sdk/testing';

import { EngineMessage } from './messages';
import { flankingCheck, latchOutcome, PositioningEffect, positioningLines, reactionCheck } from './positioning-effects';
import { positioningInPlay } from './positioning-in-play';
import type { PositioningInPlay } from './positioning-in-play';
import { inPlay } from './testing';

const flank: RuleJson = { key: 'FlankingOverride', feet: 10 };
const quiet: RuleJson = { key: 'ReactionBlock', unlessLevelHigher: true };
const hush: RuleJson = { key: 'ReactionBlock', unlessLevelHigher: false };
const latch: RuleJson = { key: 'Latch', speedPenalty: 10, duration: { type: 'next-turn-end' } };

function read(placed: ReadonlyArray<readonly [RuleJson, string]>): PositioningInPlay {
  const rules = placed.map(([element, on], rule) => inPlay(element, on, { rule }));

  return positioningInPlay({ rules, facts: new PredicateFacts([], CORE_NAMESPACES) });
}

const feet = (value: number): Feet => Feet.parse(value);
const level = (value: number): Level => Level.parse(value);

describe('flankingCheck', () => {
  test('counts the companion from its own space or an empty one within the override', () => {
    const found = read([[flank, 'dromaeosaur']]);

    expect(flankingCheck(found, feet(0)).counts).toBe(true);
    expect(flankingCheck(found, feet(10)).counts).toBe(true);
    expect(flankingCheck(found, feet(15)).counts).toBe(false);
    expect(flankingCheck(found, feet(10)).origin).toStrictEqual(inPlay(flank, 'dromaeosaur').origin);
  });

  test('counts nothing without an override', () => {
    expect(flankingCheck(read([]), feet(0))).toStrictEqual({ counts: false, reach: undefined, origin: undefined });
  });

  test('takes the furthest of several overrides', () => {
    const wide: RuleJson = { key: 'FlankingOverride', feet: 20 };

    expect(
      flankingCheck(
        read([
          [flank, 'a'],
          [wide, 'b'],
        ]),
        feet(20),
      ),
    ).toMatchObject({ counts: true, reach: 20 });
  });
});

describe('reactionCheck', () => {
  test('blocks a creature the companion threatens', () => {
    const found = read([[hush, 'snake']]);
    const result = reactionCheck(found, { threatenedByCompanion: true, level: level(9), masterLevel: level(3) });

    expect(result.blocked).toBe(true);
    expect(result.reason).toStrictEqual({ key: EngineMessage.PositioningReactionBlocked });
  });

  test('lets a creature the companion does not threaten react', () => {
    const found = read([[hush, 'snake']]);

    expect(reactionCheck(found, { threatenedByCompanion: false, level: level(1), masterLevel: level(3) }).blocked).toBe(
      false,
    );
  });

  test('frees a higher-level creature only when the block says so', () => {
    const higher = { threatenedByCompanion: true, level: level(5), masterLevel: level(3) };
    const equal = { threatenedByCompanion: true, level: level(3), masterLevel: level(3) };

    expect(reactionCheck(read([[quiet, 'snake']]), higher).blocked).toBe(false);
    expect(reactionCheck(read([[quiet, 'snake']]), equal).blocked).toBe(true);
    expect(reactionCheck(read([[hush, 'snake']]), higher).blocked).toBe(true);
  });

  test('blocks nothing without a block in play', () => {
    expect(
      reactionCheck(read([]), { threatenedByCompanion: true, level: level(1), masterLevel: level(1) }).blocked,
    ).toBe(false);
  });
});

describe('latchOutcome', () => {
  test('cuts the Speed of a smaller target and takes its Fly', () => {
    const outcome = latchOutcome(read([[latch, 'crocodile']]), { latcher: Size.Medium, target: Size.Small });

    expect(outcome).toMatchObject({ speedPenalty: 10, losesFly: true, duration: { type: 'next-turn-end' } });
  });

  test('holds a target as large or larger without penalty', () => {
    const found = read([[latch, 'crocodile']]);

    expect(latchOutcome(found, { latcher: Size.Medium, target: Size.Medium })).toMatchObject({
      speedPenalty: 0,
      losesFly: false,
    });
    expect(latchOutcome(found, { latcher: Size.Medium, target: Size.Large })).toMatchObject({ losesFly: false });
  });

  test('is nothing without a latch in play', () => {
    expect(latchOutcome(read([]), { latcher: Size.Medium, target: Size.Small })).toBeUndefined();
  });
});

describe('positioningLines', () => {
  test('states each effect in play as a message with its origin', () => {
    const lines = positioningLines(
      read([
        [flank, 'dromaeosaur'],
        [quiet, 'snake'],
        [latch, 'crocodile'],
      ]),
    );

    expect(lines.map(({ effect, text }) => [effect, text])).toStrictEqual([
      [PositioningEffect.Flanking, { key: EngineMessage.PositioningFlanking, params: { feet: 10 } }],
      [PositioningEffect.ReactionBlock, { key: EngineMessage.PositioningReactionBlockUnlessHigher }],
      [PositioningEffect.Latch, { key: EngineMessage.PositioningLatch, params: { feet: 10 } }],
    ]);
    expect(lines[0]?.origin).toStrictEqual(inPlay(flank, 'dromaeosaur').origin);
  });

  test('is empty when nothing is in play', () => {
    expect(positioningLines(read([]))).toStrictEqual([]);
  });
});
