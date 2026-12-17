import { SlotKey, uniqueItems } from '@pioneer/rules/sdk';
import type { ValueOf } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { CountDelta, heldCount, SlotCountKey, spentAfter } from './counted-resources';
import type { CountedMaxima } from './counted-resources';
import { ResourceCount } from './resource-count';
import type { ResourcesSpent } from './resources';

/** Every prepared slot's key starts so (`prepared-spells.ts`). */
const PREPARED_PREFIX = 'prepared:';

/** The rank part of a cantrip slot's key: cantrips are cast at will and never expended. */
const CANTRIP = 'cantrip';

/** The most prepared slots a character can have expended at once: far past any class's slots. */
export const EXPENDED_MAX = 200;

/**
 * The prepared slots whose spell has been cast since the last daily preparations, by slot key, oldest first (ADR
 * 0013). Each is also counted in `resources.slots` under its entry, pool and rank, which stays the source of what is
 * held: a slot spent by hand (`spendSlot`) counts as used without saying which spell it was.
 */
export const ExpendedSchema = z.array(SlotKey).max(EXPENDED_MAX).readonly().check(uniqueItems);

export type Expended = z.infer<typeof ExpendedSchema>;

/** The play edits that cast the spell prepared in one slot, and take such a cast back. */
export const PreparedCastField = {
  /** The spell prepared in a slot is cast: the slot is expended, and one slot of its rank and pool is spent. */
  CastPrepared: 'castPrepared',
  /** A cast from a prepared slot taken back: the slot holds its spell again, and the slot count is refunded. */
  UncastPrepared: 'uncastPrepared',
} as const;

export type PreparedCastField = ValueOf<typeof PreparedCastField>;

export const PreparedCastSchema = z.discriminatedUnion('field', [
  z.object({ field: z.literal(PreparedCastField.CastPrepared), slot: SlotKey }),
  z.object({ field: z.literal(PreparedCastField.UncastPrepared), slot: SlotKey }),
]);

export type PreparedCast = z.infer<typeof PreparedCastSchema>;

/** Whether `command` casts from a prepared slot or takes such a cast back. */
export function isPreparedCast<Command extends { readonly field: unknown }>(
  command: Command,
): command is Extract<Command, PreparedCast> {
  return Object.values<unknown>(PreparedCastField).includes(command.field);
}

/**
 * The slot count a prepared slot is counted under: `prepared:wizard:3:1` is `wizard:3`, a pool's
 * `prepared:wizard:curriculum:1:0` is `wizard:curriculum:1`. Undefined for a cantrip slot, which is never spent, and
 * for any key that isn't a prepared slot's.
 */
export function preparedCountKey(slot: SlotKey): SlotCountKey | undefined {
  if (!slot.startsWith(PREPARED_PREFIX)) {
    return undefined;
  }

  const parts = slot.slice(PREPARED_PREFIX.length).split(':');
  // entry, [pool], rank, index
  const place = parts.slice(0, -1);
  const rank = place.at(-1);

  if (place.length < 2 || place.length > 3 || rank === undefined || rank === CANTRIP || !/^\d+$/u.test(rank)) {
    return undefined;
  }

  return SlotCountKey.parse(place.join(':'));
}

/** Why a cast from a prepared slot, or taking one back, is refused. */
export const PreparedCastProblem = {
  /** The key is no prepared slot of a rank that is spent: a cantrip, a repertoire slot, or not a slot. */
  NotPreparedSlot: 'not-prepared-slot',
  /** The character has no slots of that entry, pool and rank. */
  UnknownSlot: 'unknown-slot',
  /** The slot's spell has already been cast today. */
  AlreadyExpended: 'already-expended',
  /** Every slot of that rank and pool is spent. */
  NoSlotLeft: 'no-slot-left',
  /** The slot's spell wasn't cast, so there is nothing to take back. */
  NotExpended: 'not-expended',
} as const;

export type PreparedCastProblem = ValueOf<typeof PreparedCastProblem>;

/** The part of a play state a prepared cast reads and writes. */
export interface PreparedCastPlay {
  readonly resources: ResourcesSpent;
  readonly expended: Expended;
}

/** Why `command` can't be made now, or undefined when it can. */
export function preparedCastProblem(
  play: PreparedCastPlay,
  command: PreparedCast,
  counted: CountedMaxima,
): PreparedCastProblem | undefined {
  const key = preparedCountKey(command.slot);

  if (key === undefined) {
    return PreparedCastProblem.NotPreparedSlot;
  }

  if (!counted.slots.has(key)) {
    return PreparedCastProblem.UnknownSlot;
  }

  const expended = play.expended.includes(command.slot);

  if (command.field === PreparedCastField.UncastPrepared) {
    return expended ? undefined : PreparedCastProblem.NotExpended;
  }

  if (expended) {
    return PreparedCastProblem.AlreadyExpended;
  }

  const held = heldCount({ spent: play.resources.slots, maxima: counted.slots, key });

  return held === ResourceCount.parse(0) ? PreparedCastProblem.NoSlotLeft : undefined;
}

const SPEND = CountDelta.parse(1);
const REFUND = CountDelta.parse(-1);

/**
 * `play` after a cast from a prepared slot, or after taking one back: the slot is expended (or holds its spell again)
 * and one slot of its count is spent (or refunded). An edit `preparedCastProblem` refuses changes nothing.
 */
export function afterPreparedCast<Play extends PreparedCastPlay>(
  play: Play,
  command: PreparedCast,
  counted: CountedMaxima,
): Play {
  const key = preparedCountKey(command.slot);

  if (key === undefined || preparedCastProblem(play, command, counted) !== undefined) {
    return play;
  }

  const casting = command.field === PreparedCastField.CastPrepared;
  const slots = spentAfter({ spent: play.resources.slots, maxima: counted.slots, key }, casting ? SPEND : REFUND);
  const expended = casting ? [...play.expended, command.slot] : play.expended.filter((each) => each !== command.slot);

  return { ...play, resources: { ...play.resources, slots }, expended };
}

/**
 * `expended` with no more slots under each count than `slots` has spent there, so a refund or daily preparations
 * gives the spells back: the slots cast last are given back first. Slots spent by hand beyond those expended stay
 * unnamed.
 */
export function expendedWithin(expended: Expended, slots: ResourcesSpent['slots']): Expended {
  const kept = new Map<string, number>();

  const within = expended.filter((slot) => {
    const key = preparedCountKey(slot);

    if (key === undefined) {
      return false;
    }

    const count = (kept.get(key) ?? 0) + 1;
    kept.set(key, count);

    return count <= (slots[key] ?? 0);
  });

  return within.length === expended.length ? expended : within;
}
