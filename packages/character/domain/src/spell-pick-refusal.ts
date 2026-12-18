import type { SlotKey } from '@pioneer/rules/sdk';
import { message } from '@pioneer/shared/kernel';

import type { CharacterDocument } from './character-document';
import { FamiliarSpellRefusal, familiarSpellRefusal, isFamiliarSpellKey } from './familiar-spells';
import { PreparedRefusal, preparedRefusal } from './prepared-refusal';
import { isSpellSlotKey } from './prepared-spells';
import type { PreparedReads } from './prepared-spells';
import { isSignatureKey, SignatureRefusal, signatureRefusal } from './signature-spells';
import type { SlotPick } from './slot-offer';
import { NOT_OFFERED, SlotRefusalField } from './slot-refusals';
import type { SlotRefusal } from './slot-refusals';

const NOT_OPEN: SlotRefusal = { field: SlotRefusalField.Slot, message: message('character.validation.slotNotOpen') };

/** The refusal for each reason a prepared or repertoire slot refuses a spell. */
const PREPARED_REFUSALS: Readonly<Record<PreparedRefusal, SlotRefusal>> = {
  [PreparedRefusal.NotOpen]: NOT_OPEN,
  [PreparedRefusal.NotOffered]: NOT_OFFERED,
  [PreparedRefusal.NoAccess]: {
    field: SlotRefusalField.Selection,
    message: message('character.validation.spellNoAccess'),
  },
  [PreparedRefusal.NotInSpellbook]: {
    field: SlotRefusalField.Selection,
    message: message('character.validation.spellNotInSpellbook'),
  },
  [PreparedRefusal.AlreadyPrepared]: {
    field: SlotRefusalField.Selection,
    message: message('character.validation.cantripAlreadyPrepared'),
  },
};

/** The refusal for each reason a signature slot refuses a spell. */
const SIGNATURE_REFUSALS: Readonly<Record<SignatureRefusal, SlotRefusal>> = {
  [SignatureRefusal.NotOpen]: NOT_OPEN,
  [SignatureRefusal.NotOffered]: NOT_OFFERED,
};

const FAMILIAR_REFUSALS: Readonly<Record<FamiliarSpellRefusal, SlotRefusal>> = {
  [FamiliarSpellRefusal.NotOpen]: NOT_OPEN,
  [FamiliarSpellRefusal.NotOffered]: NOT_OFFERED,
};

/** Whether `slot` is a spell pick's key: a prepared, repertoire, signature or familiar spell slot's. */
export function isSpellPickKey(slot: SlotKey): boolean {
  return isSpellSlotKey(slot) || isSignatureKey(slot) || isFamiliarSpellKey(slot);
}

/**
 * Why a spell pick's spell can't go in its slot, or undefined when it can: a prepared or repertoire slot takes a spell
 * it offers at the character's level; a signature slot, one its entry's repertoire knows at its rank (#479).
 */
export function spellPickRefusal(
  document: CharacterDocument,
  reads: PreparedReads,
  pick: SlotPick,
): SlotRefusal | undefined {
  if (isFamiliarSpellKey(pick.slot)) {
    const refusal = familiarSpellRefusal(document, reads, pick);

    return refusal === undefined ? undefined : FAMILIAR_REFUSALS[refusal];
  }

  if (isSignatureKey(pick.slot)) {
    const refusal = signatureRefusal(document, reads, pick);

    return refusal === undefined ? undefined : SIGNATURE_REFUSALS[refusal];
  }

  const refusal = preparedRefusal(document, reads, pick);

  return refusal === undefined ? undefined : PREPARED_REFUSALS[refusal];
}
