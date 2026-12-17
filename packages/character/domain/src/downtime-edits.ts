import type { CharacterDocument } from './character-document';
import { withCraftingEdit } from './crafting';
import type { DowntimePatch } from './downtime-patch';
import { withFormulaEdit } from './formula-book';
import { isFormulaPatch } from './formula-patch';
import type { EditInputs } from './item-purchase';
import { withRetrainingEdit } from './retraining';
import { isRetrainingPatch } from './retraining-patch';

/** The document with the downtime edit `patch` made: a retraining, the formula book or a crafting project. */
export function withDowntimeEdit(
  document: CharacterDocument,
  patch: DowntimePatch,
  inputs: EditInputs,
): CharacterDocument {
  if (isRetrainingPatch(patch)) {
    return withRetrainingEdit(document, patch);
  }

  return isFormulaPatch(patch) ? withFormulaEdit(document, patch, inputs) : withCraftingEdit(document, patch, inputs);
}
