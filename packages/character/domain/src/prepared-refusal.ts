import type { ValueOf } from '@pioneer/shared/kernel';

import type { CharacterDocument } from './character-document';
import { NO_DEITY_SPELLS } from './deity-ranks';
import { PreparedPickProblem } from './prepared-pick-problem';
import { cantripGroup, NO_LISTED_SPELLS, preparedSlots, problemOf } from './prepared-spells';
import type { PreparedReads } from './prepared-spells';
import type { SlotPick } from './slot-offer';

/**
 * Why a prepared slot refuses a spell: the character hasn't the slot at its level, or it doesn't offer the spell, an
 * uncommon or rare one that fits but has no access saying so. A pool's slot needs no access, so it only ever doesn't
 * offer one. A slot of an entry with a spellbook refuses a spell that would fit but isn't in the book (ADR 0013).
 */
export const PreparedRefusal = {
  NotOpen: 'notOpen',
  NotOffered: 'notOffered',
  NoAccess: 'noAccess',
  NotInSpellbook: 'notInSpellbook',
  /** A cantrip another of the entry's own cantrip slots holds already (`cantripGroup`). */
  AlreadyPrepared: 'alreadyPrepared',
} as const;

export type PreparedRefusal = ValueOf<typeof PreparedRefusal>;

/**
 * Why a pick's spell can't go in its prepared slot, or undefined when it can. A cantrip another cantrip slot of the
 * same prepared entry holds is refused (`cantripGroup`); a ranked spell may be prepared in several slots.
 */
export function preparedRefusal(
  document: CharacterDocument,
  reads: PreparedReads,
  { slot: key, selection }: SlotPick,
): PreparedRefusal | undefined {
  const slots = preparedSlots(document, reads);
  const slot = slots.find((each) => each.key === key);

  if (slot === undefined) {
    return PreparedRefusal.NotOpen;
  }

  if (slot.options.some((spell) => spell.id === selection)) {
    const group = cantripGroup(slot);
    const repeated =
      group !== undefined &&
      slots.some((other) => other.key !== key && cantripGroup(other) === group && other.stored === selection);

    return repeated ? PreparedRefusal.AlreadyPrepared : undefined;
  }

  const named = reads.spells.spell(selection);

  if (named !== undefined && slot.spellbook && !(document.build.spellbooks[slot.entry] ?? []).includes(named.id)) {
    const withoutBook = preparedSlots(
      { ...document, build: { ...document.build, spellbooks: withoutEntry(document.build.spellbooks, slot.entry) } },
      reads,
    ).find((each) => each.key === key);

    if (withoutBook?.options.some((spell) => spell.id === named.id) === true) {
      return PreparedRefusal.NotInSpellbook;
    }
  }

  if (named === undefined || slot.pool !== undefined || slot.granted || slot.deitySpell) {
    return PreparedRefusal.NotOffered;
  }

  const noAccess =
    problemOf(named, {
      ...slot,
      takes: undefined,
      deity: NO_DEITY_SPELLS,
      listed: NO_LISTED_SPELLS,
      gift: undefined,
      gifts: [],
      floating: false,
    }) === PreparedPickProblem.NoAccess;

  return noAccess ? PreparedRefusal.NoAccess : PreparedRefusal.NotOffered;
}

function withoutEntry(
  books: CharacterDocument['build']['spellbooks'],
  entry: string,
): CharacterDocument['build']['spellbooks'] {
  return Object.fromEntries(Object.entries(books).filter(([each]) => each !== entry));
}
