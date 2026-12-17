import type { ChoiceValue } from '@pioneer/rules/rule-elements';
import type { SlotKey } from '@pioneer/rules/sdk';
import { message } from '@pioneer/shared/kernel';
import type { MessageDescriptor, ValueOf } from '@pioneer/shared/kernel';

import { ALTERNATE_BOOSTS, ALTERNATE_BOOSTS_SLOT, boostSets, flawSlots } from './attribute-boosts';
import type { BoostContent, BoostSet, BoostSlot, FlawSlot } from './attribute-boosts';
import type { CharacterDocument } from './character-document';

/** The part of a pick a refusal blames. */
export const SlotRefusalField = { Slot: 'slot', Selection: 'selection' } as const;

export type SlotRefusalField = ValueOf<typeof SlotRefusalField>;

/** Why a pick is refused, and which part of it is wrong. */
export interface SlotRefusal {
  readonly field: SlotRefusalField;
  readonly message: MessageDescriptor;
}

export const NOT_OFFERED: SlotRefusal = {
  field: SlotRefusalField.Selection,
  message: message('character.validation.selectionNotOffered'),
};

/** The boost slot `slot` and its set, if it is one the character has. */
export interface BoostSlotIn {
  readonly set: BoostSet;
  readonly boost: BoostSlot;
}

/** Boost sets already read, by content and document: documents and content are never changed in place. */
const BOOST_SETS = new WeakMap<BoostContent, WeakMap<CharacterDocument, ReturnType<typeof boostSets>>>();

function boostSetsOf(document: CharacterDocument, boosts: BoostContent): ReturnType<typeof boostSets> {
  const byDocument = BOOST_SETS.get(boosts) ?? new WeakMap<CharacterDocument, ReturnType<typeof boostSets>>();
  BOOST_SETS.set(boosts, byDocument);
  const known = byDocument.get(document) ?? boostSets(document, boosts);
  byDocument.set(document, known);

  return known;
}

export function boostSlotIn(document: CharacterDocument, boosts: BoostContent, slot: SlotKey): BoostSlotIn | undefined {
  for (const set of boostSetsOf(document, boosts)) {
    const boost = set.slots.find((each) => each.key === slot);

    if (boost !== undefined) {
      return { set, boost };
    }
  }

  return undefined;
}

/** Why `selection` can't go in the boost slot: its boost must allow it, and no other boost of its set raise it. */
export function boostRefusal({ set, boost }: BoostSlotIn, selection: ChoiceValue): SlotRefusal | undefined {
  if (!boost.options.some((attribute) => attribute === selection)) {
    return NOT_OFFERED;
  }

  const taken = set.slots.some((other) => other.key !== boost.key && other.pick === selection);

  return taken ? { field: SlotRefusalField.Selection, message: message('character.validation.boostTaken') } : undefined;
}

/** The voluntary flaw slot `slot` and the character's other flaw slots, if it is one the character has. */
export interface FlawSlotIn {
  readonly slots: ReadonlyArray<FlawSlot>;
  readonly flaw: FlawSlot;
}

export function flawSlotIn(document: CharacterDocument, boosts: BoostContent, slot: SlotKey): FlawSlotIn | undefined {
  const slots = flawSlots(document, boosts);
  const flaw = slots.find((each) => each.key === slot);

  return flaw === undefined ? undefined : { slots, flaw };
}

/** Why `selection` can't go in the flaw slot: neither the ancestry nor another voluntary flaw may lower it already. */
export function flawRefusal({ slots, flaw }: FlawSlotIn, selection: ChoiceValue): SlotRefusal | undefined {
  if (!flaw.options.some((attribute) => attribute === selection)) {
    return NOT_OFFERED;
  }

  const taken = slots.some((other) => other.key !== flaw.key && other.pick === selection);

  return taken ? { field: SlotRefusalField.Selection, message: message('character.validation.flawTaken') } : undefined;
}

/**
 * Why `selection` can't go in the alternate ancestry boosts slot, or undefined when it can: the slot takes only
 * `ALTERNATE_BOOSTS`. Undefined as well for any other slot, which this doesn't judge.
 */
export function alternateBoostsRefusal(slot: SlotKey, selection: ChoiceValue): SlotRefusal | undefined {
  if (slot !== ALTERNATE_BOOSTS_SLOT) {
    return undefined;
  }

  return selection === ALTERNATE_BOOSTS ? undefined : NOT_OFFERED;
}
