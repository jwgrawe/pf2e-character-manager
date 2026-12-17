/**
 * S5: a wizard with Witch Dedication and Basic Witch Spellcasting casts witch spells. Player Core: the dedication
 * gives a familiar with two cantrips and one cantrip prepared from it a day, trained spell attack and DC with
 * Intelligence, and none of the patron's other effects (no hex cantrip, no focus pool); Basic Witch Spellcasting gives
 * the Basic Spellcasting Feat benefits (one slot of 1st rank at 4th level, 2nd at 6th, 3rd at 8th), each new rank adding
 * two common spells of that rank to the familiar. A witch by class keeps the patron's hex and its familiar's 10/5/1.
 */
import { describe, expect, test } from 'bun:test';

import { SlotStatus, SlotSubjectKind } from '../character-slot';
import { characterSlots } from '../character-slot-status';
import { characterGrants } from '../class-build';
import { characterSpellcasting } from '../spellcasting-build';
import { buildGolden } from './golden-build';
import type { GoldenSpec } from './golden-build';
import { officialRegistry } from './golden-registry';
import { goldenSheet } from './golden-sheet';

const registry = await officialRegistry();

const BOOSTS = [
  { slot: /^boost:1:ancestry/, value: 'int' },
  { slot: /^boost:1:ancestry/, value: 'dex' },
  { slot: /^boost:1:background/, value: 'int' },
  { slot: /^boost:1:background/, value: 'wis' },
  { slot: 'boost:1:free:0', value: 'int' },
  { slot: 'boost:1:free:1', value: 'dex' },
  { slot: 'boost:1:free:2', value: 'con' },
  { slot: 'boost:1:free:3', value: 'wis' },
  { slot: 'boost:5:free:0', value: 'int' },
  { slot: 'boost:5:free:1', value: 'dex' },
  { slot: 'boost:5:free:2', value: 'con' },
  { slot: 'boost:5:free:3', value: 'wis' },
];

/** A level 8 human scholar wizard (Int +4) with Witch Dedication (Faith's Flamekeeper) at 2 and its basic spellcasting at 4. */
const WIZARD_WITCH: GoldenSpec = {
  name: 'Ezren',
  level: 8,
  ancestry: 'ancestry:human',
  picks: [
    { slot: 'heritage', value: 'heritage:versatile-human' },
    { slot: 'background', value: 'background:scholar' },
    { slot: 'class', value: 'class:wizard' },
    ...BOOSTS,
    { value: 'school-of-battle-magic' },
    { value: 'staff-nexus' },
    { value: 'feat:witch-dedication' },
    { value: "Faith's Flamekeeper" },
    { value: 'feat:basic-witch-spellcasting' },
  ],
};

/** A level 3 witch of the same patron. */
const WITCH: GoldenSpec = {
  name: 'Wenna',
  level: 3,
  ancestry: 'ancestry:human',
  picks: [
    { slot: 'heritage', value: 'heritage:versatile-human' },
    { slot: 'background', value: 'background:scholar' },
    { slot: 'class', value: 'class:witch' },
    ...BOOSTS.slice(0, 8),
    { value: "Faith's Flamekeeper" },
  ],
};

/** Each of the character's slots whose key starts with `prefix`, by key. */
function slotKeys(build: ReturnType<typeof buildGolden>, prefix: string): ReadonlyArray<string> {
  return characterSlots(build.document, build.content)
    .filter((slot) => slot.status !== SlotStatus.Hidden && String(slot.key).startsWith(prefix))
    .map((slot) => String(slot.key));
}

describe('S5: Witch Dedication casts witch spells', () => {
  const build = buildGolden(registry, WIZARD_WITCH);
  const entries = characterSpellcasting(characterGrants(build.document, build.content));

  test('the dedication, its patron and the basic spellcasting feat are placed', () => {
    expect(build.unused).toEqual([]);
    expect(build.invalid).toEqual([]);
  });

  test('a prepared divine witch entry with one cantrip and one slot each of ranks 1 to 3 at 8th level', () => {
    const witch = entries.find((entry) => String(entry.slug) === 'witch');

    expect(witch?.preparation).toBe('prepared');
    expect(String(witch?.tradition)).toBe('divine');
    expect(slotKeys(build, 'prepared:witch:')).toEqual([
      'prepared:witch:cantrip:0',
      'prepared:witch:1:0',
      'prepared:witch:2:0',
      'prepared:witch:3:0',
    ]);
  });

  test('no hex cantrip or focus pool from the patron', () => {
    expect(entries.map((entry) => String(entry.slug)).toSorted()).toEqual(['witch', 'wizard', 'wizard-focus']);
  });

  test('the familiar knows two cantrips and two spells of each rank the archetype gave', () => {
    expect(slotKeys(build, 'familiar:')).toEqual([
      'familiar:cantrip:0',
      'familiar:cantrip:1',
      'familiar:rank:1:0',
      'familiar:rank:1:1',
      'familiar:rank:2:0',
      'familiar:rank:2:1',
      'familiar:rank:3:0',
      'familiar:rank:3:1',
    ]);

    const rank2 = characterSlots(build.document, build.content).find((slot) => String(slot.key) === 'familiar:rank:2:0');
    expect(rank2?.status === SlotStatus.Hidden ? undefined : rank2?.subject.kind).toBe(SlotSubjectKind.FamiliarSpell);
  });

  test('spell attack and DC: Int +4, expert from the wizard’s Expert Spellcaster at 7 (level 8 + 4)', () => {
    expect(goldenSheet(registry, build).spellcasting['witch']).toEqual({ attack: 8 + 4 + 4, dc: 10 + 8 + 4 + 4 });
  });
});

describe('a witch by class keeps the patron’s hex and familiar', () => {
  const build = buildGolden(registry, WITCH);
  const entries = characterSpellcasting(characterGrants(build.document, build.content));

  test('the witch focus entry with its hex cantrip', () => {
    const focus = entries.find((entry) => String(entry.slug) === 'witch-focus');

    expect(focus?.focusSpells).toHaveLength(1);
  });

  test('the familiar knows 10 cantrips, five 1st-rank spells, the lesson’s and two a level after the first', () => {
    expect(slotKeys(build, 'familiar:cantrip:')).toHaveLength(10);
    expect(slotKeys(build, 'familiar:first-rank:')).toHaveLength(5);
    expect(slotKeys(build, 'familiar:lesson')).toHaveLength(1);
    expect(slotKeys(build, 'familiar:level:')).toHaveLength(4);
  });
});
