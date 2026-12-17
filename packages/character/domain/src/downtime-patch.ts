import type { CharacterPatch, CharacterPatchField } from './character-patch';
import { CraftingPatchField, CraftingPatchSchemas } from './crafting-patch';
import type { CraftingPatch } from './crafting-patch';
import { FormulaPatchField, FormulaPatchSchemas } from './formula-patch';
import type { FormulaPatch } from './formula-patch';
import { RetrainingPatchField, RetrainingPatchSchemas } from './retraining-patch';
import type { RetrainingPatch } from './retraining-patch';

/** The downtime edits that change the build: retraining, the formula book and crafting. */
export const DowntimePatchField = {
  ...RetrainingPatchField,
  ...FormulaPatchField,
  ...CraftingPatchField,
} as const;

/** What those edits carry, for the patch schema to list beside the others. */
export const DowntimePatchSchemas = [
  ...RetrainingPatchSchemas,
  ...FormulaPatchSchemas,
  ...CraftingPatchSchemas,
] as const;

/** The edits of the Downtime tab that change the build. */
export type DowntimePatch = RetrainingPatch | FormulaPatch | CraftingPatch;

const FIELDS: ReadonlySet<CharacterPatchField> = new Set<CharacterPatchField>(Object.values(DowntimePatchField));

/** Whether `patch` is a downtime edit (`DowntimePatch`). */
export function isDowntimePatch(patch: CharacterPatch): patch is DowntimePatch {
  return FIELDS.has(patch.field);
}
