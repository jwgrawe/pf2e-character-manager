import type { CharacterDocument } from './character-document';
import { SlotSubjectKind } from './character-slot';
import type { CharacterSlot } from './character-slot';
import { familiarAbilitySlots } from './familiar-ability-slots';
import { invalidReason, invalidSlot, validSlot } from './slot-read';
import type { SlotRead } from './slot-read';
import type { SlotContent } from './slot-reads';

/**
 * Each of the day's familiar and master ability slots: a pick is invalid when the slot doesn't take it any more (an
 * ability whose prerequisite the character no longer meets, or one another slot holds).
 */
export function familiarAbilityStatuses(document: CharacterDocument, content: SlotContent): Array<CharacterSlot> {
  return familiarAbilitySlots(document, content).map((slot) => {
    const read: SlotRead = {
      key: slot.key,
      subject: { kind: SlotSubjectKind.FamiliarAbility },
      stored: slot.stored,
      planned: undefined,
    };

    if (slot.stored === undefined || slot.pick !== undefined) {
      return validSlot(read, slot.pick?.name);
    }

    return invalidSlot(read, slot.stored, invalidReason(slot.stored, content.lookup));
  });
}
