import { ContentId, DegreeOfSuccessSchema } from '@pioneer/rules/sdk';
import * as z from 'zod';

import type { CharacterPatch, CharacterPatchField } from './character-patch';
import { CraftDays } from './crafting-fields';
import { EarnRank } from './earn-income-fields';
import { ItemQuantity } from './inventory';

/** The crafting edits: start a project, work days on it, finish it on the check or give it up. */
export const CraftingPatchField = {
  /** A project begun at the rank in Crafting the player reports: half the price of the batch paid in raw materials. */
  StartCrafting: 'startCrafting',
  /** Days of work added to the project; the first four set it up. */
  WorkCrafting: 'workCrafting',
  /** The Crafting check rolled: the degree makes the item, or loses the project. */
  FinishCrafting: 'finishCrafting',
  /** The project given up; the raw materials come back in full. */
  CancelCrafting: 'cancelCrafting',
} as const;

/** What the crafting edits carry, for the patch schema to list beside the others. */
export const CraftingPatchSchemas = [
  z.object({
    field: z.literal(CraftingPatchField.StartCrafting),
    item: ContentId,
    rank: EarnRank,
    quantity: ItemQuantity.optional(),
  }),
  z.object({ field: z.literal(CraftingPatchField.WorkCrafting), days: CraftDays }),
  z.object({ field: z.literal(CraftingPatchField.FinishCrafting), rank: EarnRank, degree: DegreeOfSuccessSchema }),
  z.object({ field: z.literal(CraftingPatchField.CancelCrafting) }),
] as const;

export type CraftingPatch = Extract<
  CharacterPatch,
  { readonly field: (typeof CraftingPatchField)[keyof typeof CraftingPatchField] }
>;

const FIELDS: ReadonlySet<CharacterPatchField> = new Set<CharacterPatchField>(Object.values(CraftingPatchField));

/** Whether `patch` is a crafting edit (`CraftingPatch`). */
export function isCraftingPatch(patch: CharacterPatch): patch is CraftingPatch {
  return FIELDS.has(patch.field);
}
