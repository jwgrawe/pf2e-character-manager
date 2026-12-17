import { EntrySlug, FamiliarKind } from '@pioneer/rules/sdk';

import type { CharacterDocument } from './character-document';
import { familiarAbilitySlots } from './familiar-ability-slots';
import type { FamiliarAbilitySlot } from './familiar-ability-slots';
import type { SlotContent } from './slot-reads';

/** The ability that lets a construct familiar's master change one of its abilities once a day (Tian Xia Character Guide). */
export const VERSATILE_FORM = EntrySlug.parse('action:versatile-form');

/** A slot Versatile Form can change: the ability it holds now, and the abilities that can take its place. */
export interface VersatileFormSwap {
  readonly slot: FamiliarAbilitySlot;
}

/**
 * The slots Versatile Form changes the ability of: every slot holding an ability but the one holding Versatile Form
 * itself, each with the same options a daily pick has (the same prerequisites, none another slot holds). Empty unless a
 * slot holds Versatile Form, the master meets its prerequisites (trained in Crafting) and the familiar is a construct.
 * A familiar whose kind is not recorded is not ruled out, as for the daily pick. The once-per-day limit is the
 * ability's own use count, spent when the swap is made.
 */
export function versatileFormSwaps(
  document: CharacterDocument,
  content: SlotContent,
  kind: FamiliarKind | undefined,
): Array<VersatileFormSwap> {
  if (kind !== undefined && kind !== FamiliarKind.Construct) {
    return [];
  }

  const slots = familiarAbilitySlots(document, content);
  const holder = slots.find(({ pick }) => pick?.slug === VERSATILE_FORM);

  if (holder === undefined) {
    return [];
  }

  return slots
    .filter((slot) => slot.key !== holder.key && slot.pick !== undefined)
    .map((slot) => ({
      slot: { ...slot, options: slot.options.filter(({ id }) => id !== slot.pick?.id) },
    }));
}
