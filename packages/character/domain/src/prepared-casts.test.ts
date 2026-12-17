import { describe, expect, test } from 'bun:test';

import { HitPoints, SlotKey } from '@pioneer/rules/sdk';

import { CharacterSchemaVersion } from './character-document-upgrades';
import { decodeCharacterDocument } from './character-document';
import { Boundary, SlotCountKey } from './counted-resources';
import type { CountedMaxima } from './counted-resources';
import { applyPlayCommand, FRESH_PLAY, PlayCommandField } from './play-state';
import type { PlayCommand, PlayState } from './play-state';
import { expendedWithin, PreparedCastProblem, preparedCastProblem, preparedCountKey } from './prepared-casts';
import { NO_RESOURCES, ResourceCount } from './resources';
import { PAST_DOCUMENTS, within } from './testing';

const FIRST = SlotKey.parse('prepared:wizard:1:0');
const SECOND = SlotKey.parse('prepared:wizard:1:1');
const CURRICULUM = SlotKey.parse('prepared:wizard:curriculum:1:0');
const RANK_ONE = SlotCountKey.parse('wizard:1');
const CURRICULUM_ONE = SlotCountKey.parse('wizard:curriculum:1');

/** Two 1st-rank wizard slots and one curriculum slot, back at daily preparations. */
const counted: CountedMaxima = {
  slots: new Map([
    [RANK_ONE, { max: ResourceCount.parse(2), boundary: Boundary.Day }],
    [CURRICULUM_ONE, { max: ResourceCount.parse(1), boundary: Boundary.Day }],
  ]),
  uses: new Map(),
};

const limits = within(HitPoints.parse(20), NO_RESOURCES, counted);

function run(play: PlayState, ...commands: ReadonlyArray<PlayCommand>): PlayState {
  return commands.reduce((current, command) => applyPlayCommand(current, command, limits), play);
}

const cast = (slot: SlotKey): PlayCommand => ({ field: PlayCommandField.CastPrepared, slot });
const uncast = (slot: SlotKey): PlayCommand => ({ field: PlayCommandField.UncastPrepared, slot });

describe('preparedCountKey', () => {
  test("reads the slot count from a prepared slot's key, a pool's too", () => {
    expect(preparedCountKey(FIRST)).toBe(RANK_ONE);
    expect(preparedCountKey(CURRICULUM)).toBe(CURRICULUM_ONE);
  });

  test('has none for cantrips, repertoire slots and other keys', () => {
    expect(preparedCountKey(SlotKey.parse('prepared:wizard:cantrip:0'))).toBeUndefined();
    expect(preparedCountKey(SlotKey.parse('repertoire:bard:1:0'))).toBeUndefined();
    expect(preparedCountKey(SlotKey.parse('class'))).toBeUndefined();
  });
});

describe('casting a prepared spell', () => {
  test('expends that slot and spends one of its rank, apart from the pool', () => {
    const after = run(FRESH_PLAY, cast(SECOND), cast(CURRICULUM));

    expect(after.expended).toStrictEqual([SECOND, CURRICULUM]);
    expect(after.resources.slots).toStrictEqual({ [RANK_ONE]: ResourceCount.parse(1), [CURRICULUM_ONE]: ResourceCount.parse(1) });
  });

  test('taking the cast back gives the slot its spell and the count back', () => {
    const after = run(FRESH_PLAY, cast(FIRST), cast(SECOND), uncast(FIRST));

    expect(after.expended).toStrictEqual([SECOND]);
    expect(after.resources.slots[RANK_ONE]).toBe(ResourceCount.parse(1));
  });

  test('refuses a second cast of one slot, a cast with no slot left, and an uncast of a slot not cast', () => {
    const once = run(FRESH_PLAY, cast(FIRST));
    expect(preparedCastProblem(once, { field: PlayCommandField.CastPrepared, slot: FIRST }, counted)).toBe(PreparedCastProblem.AlreadyExpended);
    expect(preparedCastProblem(once, { field: PlayCommandField.UncastPrepared, slot: SECOND }, counted)).toBe(PreparedCastProblem.NotExpended);

    const spentByHand = run(FRESH_PLAY, { field: PlayCommandField.SpendSlot, slot: RANK_ONE }, { field: PlayCommandField.SpendSlot, slot: RANK_ONE });
    expect(preparedCastProblem(spentByHand, { field: PlayCommandField.CastPrepared, slot: FIRST }, counted)).toBe(PreparedCastProblem.NoSlotLeft);
    // Refused edits change nothing.
    expect(run(spentByHand, cast(FIRST))).toStrictEqual(spentByHand);
  });

  test('refuses a cantrip slot and a slot of a rank the character has none of', () => {
    expect(preparedCastProblem(FRESH_PLAY, { field: PlayCommandField.CastPrepared, slot: SlotKey.parse('prepared:wizard:cantrip:0') }, counted)).toBe(
      PreparedCastProblem.NotPreparedSlot,
    );
    expect(preparedCastProblem(FRESH_PLAY, { field: PlayCommandField.CastPrepared, slot: SlotKey.parse('prepared:wizard:3:0') }, counted)).toBe(
      PreparedCastProblem.UnknownSlot,
    );
  });

  test('a slot refunded by hand gives back the spell cast last of that count', () => {
    const after = run(FRESH_PLAY, cast(FIRST), cast(SECOND), { field: PlayCommandField.RefundSlot, slot: RANK_ONE });

    expect(after.expended).toStrictEqual([FIRST]);
  });

  test('daily preparations give every prepared spell back', () => {
    const after = run(FRESH_PLAY, cast(FIRST), cast(CURRICULUM), { field: PlayCommandField.DailyPreparations });

    expect(after.expended).toStrictEqual([]);
    expect(after.resources.slots).toStrictEqual({ [RANK_ONE]: ResourceCount.parse(0), [CURRICULUM_ONE]: ResourceCount.parse(0) });
  });
});

describe('expendedWithin', () => {
  test('keeps the list as it is while every count covers it', () => {
    const expended = [FIRST, SECOND];

    expect(expendedWithin(expended, { [RANK_ONE]: ResourceCount.parse(2) })).toBe(expended);
    expect(expendedWithin(expended, {})).toStrictEqual([]);
  });
});

describe('play state upgrade', () => {
  test('a version 31 document reads as no prepared spell cast', () => {
    expect(decodeCharacterDocument(PAST_DOCUMENTS.get(CharacterSchemaVersion.parse(31))).play.expended).toStrictEqual([]);
  });
});
