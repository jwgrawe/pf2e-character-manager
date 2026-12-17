import { describe, expect, test } from 'bun:test';

import { PredicateFacts } from '@pioneer/rules/predicate';
import { Feet, RollOption } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES } from '@pioneer/rules/sdk/testing';
import type { RuleJson } from '@pioneer/rules/sdk/testing';

import { positioningInPlay } from './positioning-in-play';
import type { PositioningInPlay } from './positioning-in-play';
import { inPlay } from './testing';

const flank: RuleJson = { key: 'FlankingOverride', feet: 10 };
const quiet: RuleJson = { key: 'ReactionBlock', unlessLevelHigher: true };
const latch: RuleJson = { key: 'Latch', speedPenalty: 10, duration: { type: 'next-turn-end' } };

function read(
  placed: ReadonlyArray<readonly [RuleJson, string]>,
  options: ReadonlyArray<string> = [],
): PositioningInPlay {
  const rules = placed.map(([element, on], rule) => inPlay(element, on, { rule }));

  const facts = new PredicateFacts(
    options.map((option) => RollOption.parse(option)),
    CORE_NAMESPACES,
  );

  return positioningInPlay({ rules, facts });
}

describe('positioning rule elements in play', () => {
  test('each element is read with the rule it comes from', () => {
    const found = read([
      [flank, 'dromaeosaur'],
      [quiet, 'snake'],
      [latch, 'crocodile'],
    ]);

    expect(found.flanking).toEqual([{ feet: Feet.parse(10), origin: inPlay(flank, 'dromaeosaur').origin }]);
    expect(found.reactionBlocks).toEqual([{ unlessLevelHigher: true, origin: inPlay(quiet, 'snake').origin }]);
    expect(found.latches).toEqual([
      { speedPenalty: Feet.parse(10), duration: { type: 'next-turn-end' }, origin: inPlay(latch, 'crocodile').origin },
    ]);
  });

  test('an element whose predicate fails or is unknown is left out', () => {
    const gated = { ...flank, predicate: { nodes: ['self:effect:supporting'], roots: [0] } };

    expect(read([[gated, 'dromaeosaur']]).flanking).toEqual([]);
    expect(read([[gated, 'dromaeosaur']], ['self:effect:supporting']).flanking).toHaveLength(1);
  });

  test('other elements add nothing', () => {
    expect(read([[{ key: 'HitEffect', selectors: ['strike-damage'], effect: { kind: 'no-step' } }, 'badger']])).toEqual(
      {
        flanking: [],
        reactionBlocks: [],
        latches: [],
      },
    );
  });
});
