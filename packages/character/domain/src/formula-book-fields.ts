import { ContentId } from '@pioneer/rules/sdk';
import type { ValueOf } from '@pioneer/shared/kernel';
import * as z from 'zod';

/** The most formulas a build lists, archived ones too. */
export const FORMULAS_MAX = 2000;

/** Where a formula came from. */
export const FormulaSource = {
  /** A feat taught it: the entry names the feat. */
  Feat: 'feat',
  /** The character paid for it, through the coin ledger. */
  Purchase: 'purchase',
  /** The basic crafter's book gave it, to a character trained in Crafting. */
  Book: 'book',
  /** The player wrote it into the book by hand. */
  Manual: 'manual',
} as const;

export type FormulaSource = ValueOf<typeof FormulaSource>;

/** One formula in the book: the item it makes, where it came from and whether it is archived (ADR-0062). */
export const FormulaEntry = z.strictObject({
  item: ContentId,
  source: z.enum(FormulaSource),
  /** The feat that taught it, for a formula from a feat. */
  feat: ContentId.optional(),
  /** An archived formula stays in the book, out of the craftable list, and can be restored. */
  archived: z.boolean().default(false),
});

export type FormulaEntry = z.infer<typeof FormulaEntry>;
