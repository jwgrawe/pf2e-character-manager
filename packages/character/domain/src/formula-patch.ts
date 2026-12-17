import { ContentId } from '@pioneer/rules/sdk';
import * as z from 'zod';

import type { CharacterPatch, CharacterPatchField } from './character-patch';

/** The most formulas one starting-book edit carries. */
export const STARTING_FORMULAS_MAX = 500;

/** The formula book's edits: add a formula, buy one, archive one or restore one. */
export const FormulaPatchField = {
  /** A formula written into the book, by hand or from a feat. */
  AddFormula: 'addFormula',
  /** The formulas a character trained in Crafting starts with: the common items the rules name, those not held yet. */
  StartFormulas: 'startFormulas',
  /** A formula bought at its price for the item's level, paid through the coin ledger. */
  BuyFormula: 'buyFormula',
  /** A formula archived: out of the craftable list, still in the book (ADR-0062). */
  ArchiveFormula: 'archiveFormula',
  /** An archived formula brought back. */
  RestoreFormula: 'restoreFormula',
} as const;

/** What the formula edits carry, for the patch schema to list beside the others. */
export const FormulaPatchSchemas = [
  z.object({ field: z.literal(FormulaPatchField.AddFormula), item: ContentId, feat: ContentId.optional() }),
  z.object({
    field: z.literal(FormulaPatchField.StartFormulas),
    items: z.array(ContentId).min(1).max(STARTING_FORMULAS_MAX).readonly(),
  }),
  z.object({ field: z.literal(FormulaPatchField.BuyFormula), item: ContentId }),
  z.object({ field: z.literal(FormulaPatchField.ArchiveFormula), item: ContentId }),
  z.object({ field: z.literal(FormulaPatchField.RestoreFormula), item: ContentId }),
] as const;

export type FormulaPatch = Extract<
  CharacterPatch,
  { readonly field: (typeof FormulaPatchField)[keyof typeof FormulaPatchField] }
>;

const FIELDS: ReadonlySet<CharacterPatchField> = new Set<CharacterPatchField>(Object.values(FormulaPatchField));

/** Whether `patch` keeps the formula book (`FormulaPatch`). */
export function isFormulaPatch(patch: CharacterPatch): patch is FormulaPatch {
  return FIELDS.has(patch.field);
}
