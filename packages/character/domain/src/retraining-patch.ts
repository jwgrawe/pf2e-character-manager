import { ChoiceValue } from '@pioneer/rules/rule-elements';
import { SlotKey } from '@pioneer/rules/sdk';
import * as z from 'zod';

import type { CharacterPatch, CharacterPatchField } from './character-patch';
import { RetrainDays } from './retraining-fields';

/** The edits that start, work on or cancel a retraining. */
export const RetrainingPatchField = {
  StartRetraining: 'startRetraining',
  WorkRetraining: 'workRetraining',
  CancelRetraining: 'cancelRetraining',
} as const;

/** What the retraining edits carry, for the patch schema to list beside the others. */
export const RetrainingPatchSchemas = [
  z.object({ field: z.literal(RetrainingPatchField.StartRetraining), slot: SlotKey, to: ChoiceValue }),
  z.object({ field: z.literal(RetrainingPatchField.WorkRetraining), days: RetrainDays }),
  z.object({ field: z.literal(RetrainingPatchField.CancelRetraining) }),
] as const;

/** The edits that start, work on or cancel a retraining. */
export type RetrainingPatch = Extract<
  CharacterPatch,
  { readonly field: (typeof RetrainingPatchField)[keyof typeof RetrainingPatchField] }
>;

const FIELDS: ReadonlySet<CharacterPatchField> = new Set<CharacterPatchField>(Object.values(RetrainingPatchField));

/** Whether `patch` starts, works on or cancels a retraining (`RetrainingPatch`). */
export function isRetrainingPatch(patch: CharacterPatch): patch is RetrainingPatch {
  return FIELDS.has(patch.field);
}
