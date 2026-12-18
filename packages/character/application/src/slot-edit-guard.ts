import { CharacterPatchField, levelTimeline, repertoireSwapRefusal, slotRefusal } from '@pioneer/character/domain';
import type { Character, CharacterPatch, ClearedPick, SlotContent } from '@pioneer/character/domain';
import { message, ValidationError } from '@pioneer/shared/kernel';
import type { Temporal } from '@pioneer/shared/kernel';

import { assertRetrainingAllowed, isRetrainingEdit } from './retraining-guard';

/** Whether `patch` needs the slot content to be allowed: it picks, empties or retrains a slot. */
export function needsSlotContent(patch: CharacterPatch): boolean {
  return isSlotEdit(patch) || isRetrainingEdit(patch);
}

/** Whether `patch` picks or empties a slot. */
export function isSlotEdit(patch: CharacterPatch): boolean {
  return (
    patch.field === CharacterPatchField.SelectSlot ||
    patch.field === CharacterPatchField.ClearSlot ||
    patch.field === CharacterPatchField.OverrideSlot
  );
}

/** The message a pick override for a slot the character doesn't have is refused with. */
export const OVERRIDE_NO_SLOT = 'rules.choices.override.noSlot';

/**
 * Refuses a slot edit the slots `slots` don't allow: a selection the slot doesn't offer at any level up to 20, or for a
 * slot the character never has, and a second repertoire swap at the character's level. A selection already stored is
 * never checked again here: one a lower level hides, or content later invalidates, stays. Any other edit is let by.
 */
export function assertSlotEditAllowed(character: Character, slots: SlotContent, patch: CharacterPatch): void {
  assertRetrainingAllowed(character, slots, patch);

  // A pick made anyway (ADR 0018) skips the rules' refusal, but only into a slot the character has at some level.
  if (patch.field === CharacterPatchField.OverrideSlot) {
    const known = levelTimeline(character.document, slots).some((row) =>
      row.slots.some((slot) => slot.key === patch.slot),
    );

    if (!known) {
      throw new ValidationError([{ path: ['patch', 'slot'], message: message(OVERRIDE_NO_SLOT) }]);
    }

    return;
  }

  if (patch.field !== CharacterPatchField.SelectSlot && patch.field !== CharacterPatchField.ClearSlot) {
    return;
  }

  const selection = patch.field === CharacterPatchField.SelectSlot ? patch.selection : undefined;

  const refusal =
    (patch.field === CharacterPatchField.SelectSlot ? slotRefusal(character.document, slots, patch) : undefined) ??
    repertoireSwapRefusal(character.document, slots, { slot: patch.slot, selection });

  if (refusal !== undefined) {
    throw new ValidationError([{ path: ['patch', refusal.field], message: refusal.message }]);
  }
}

/** `character` with each of the picks an edit left unoffered cleared, as one edit. */
export function withoutPicks(
  character: Character,
  cleared: ReadonlyArray<ClearedPick>,
  now: Temporal.Instant,
): Character {
  let next = character;

  for (const pick of cleared) {
    next = next.apply({ field: CharacterPatchField.ClearSlot, slot: pick.key }, now);
  }

  return next;
}
