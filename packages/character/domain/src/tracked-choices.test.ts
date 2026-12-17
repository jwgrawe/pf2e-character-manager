import { describe, expect, test } from 'bun:test';

import { ChoiceValue } from '@pioneer/rules/rule-elements';
import { SlotKey } from '@pioneer/rules/sdk';

import type { CharacterDocument } from './character-document';
import { CharacterBuilder } from './testing';
import { pickMap, readsHold, summarizedPicks, trackedChoices } from './tracked-choices';

const FIRST = SlotKey.parse('first-slot');
const SECOND = SlotKey.parse('second-slot');
const STR = ChoiceValue.parse('str');
const DEX = ChoiceValue.parse('dex');

type Choices = CharacterDocument['build']['choices'];

function holder(): CharacterBuilder {
  return new CharacterBuilder().atLevel(3).picking(FIRST, STR);
}

/** What a read of the picks came to, kept only so the read happens. */
type Seen =
  ChoiceValue | boolean | number | ReadonlyArray<string> | ReadonlyArray<readonly [SlotKey, ChoiceValue]> | undefined;

interface Case {
  readonly name: string;
  readonly read: (choices: Choices) => Seen;
  readonly after: CharacterBuilder;
  readonly holds: boolean;
}

const CASES: ReadonlyArray<Case> = [
  {
    name: 'a pick asked for, another pick added',
    read: (choices): Seen => choices[FIRST],
    after: holder().picking(SECOND, DEX),
    holds: true,
  },
  {
    name: 'a pick asked for, that pick changed',
    read: (choices): Seen => choices[FIRST],
    after: new CharacterBuilder().atLevel(3).picking(FIRST, DEX),
    holds: false,
  },
  {
    name: 'a slot asked about by own property, that slot filled',
    read: (choices): Seen => Object.hasOwn(choices, SECOND),
    after: holder().picking(SECOND, DEX),
    holds: false,
  },
  {
    name: 'a slot asked about by in, that slot filled',
    read: (choices): Seen => SECOND in choices,
    after: holder().picking(SECOND, DEX),
    holds: false,
  },
  {
    name: 'the pick keys listed, a pick added',
    read: (choices): Seen => Object.keys(choices),
    after: holder().picking(SECOND, DEX),
    holds: false,
  },
  {
    name: 'the picks walked as a map, a pick added',
    read: (choices): Seen => [...pickMap(choices)],
    after: holder().picking(SECOND, DEX),
    holds: false,
  },
  {
    name: 'the picks sized as a map, a pick added',
    read: (choices): Seen => pickMap(choices).size,
    after: holder().picking(SECOND, DEX),
    holds: false,
  },
  {
    name: 'one pick read from a map, another pick added',
    read: (choices): Seen => pickMap(choices).get(FIRST),
    after: holder().picking(SECOND, DEX),
    holds: true,
  },
  {
    name: 'a summary of the picks, a pick added that leaves it the same',
    read: (choices): Seen => summarizedPicks(choices, (picks) => picks.includes(DEX)),
    after: holder().picking(SECOND, STR),
    holds: true,
  },
  {
    name: 'a summary of the picks, a pick added that changes it',
    read: (choices): Seen => summarizedPicks(choices, (picks) => picks.includes(DEX)),
    after: holder().picking(SECOND, DEX),
    holds: false,
  },
  {
    name: 'a pick asked for, the level changed',
    read: (choices): Seen => choices[FIRST],
    after: new CharacterBuilder().atLevel(5).picking(FIRST, STR),
    holds: false,
  },
];

describe('readsHold', () => {
  test.each(CASES)('after $name', ({ read, after, holds }) => {
    const before = holder().build().document;
    const tracked = trackedChoices(before);
    read(tracked.document.build.choices);

    expect(readsHold(tracked.reads, before, after.build().document)).toBe(holds);
  });
});
