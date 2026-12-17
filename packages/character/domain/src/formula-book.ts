import type { ContentId } from '@pioneer/rules/sdk';
import type { ValueOf } from '@pioneer/shared/kernel';

import type { CharacterDocument } from './character-document';
import { CharacterPatchField } from './character-patch';
import { withCoins } from './coin-ledger-edits';
import { FormulaSource } from './formula-book-fields';
import type { FormulaEntry } from './formula-book-fields';
import type { FormulaPatch } from './formula-patch';
import type { EditInputs } from './item-purchase';
import { payCost } from './purse';

/** The formula for `item` in the book, archived or not. */
export function formulaFor(document: CharacterDocument, item: ContentId): FormulaEntry | undefined {
  return document.build.formulas.find((formula) => formula.item === item);
}

/** Why a formula edit can't be made on the book as it stands. */
export const FormulaRefusal = {
  /** The book has the formula already. */
  Known: 'known',
  /** The book has no such formula, or it is archived already. */
  NotListed: 'notListed',
  /** The formula is not archived. */
  NotArchived: 'notArchived',
} as const;

export type FormulaRefusal = ValueOf<typeof FormulaRefusal>;

/** Why `patch` can't be made on `document`'s book, or undefined when it can. What the item is, and the coins, are the service's to check. */
export function formulaRefusal(document: CharacterDocument, patch: FormulaPatch): FormulaRefusal | undefined {
  if (patch.field === CharacterPatchField.StartFormulas) {
    return patch.items.every((item) => formulaFor(document, item) !== undefined) ? FormulaRefusal.Known : undefined;
  }

  const held = formulaFor(document, patch.item);

  switch (patch.field) {
    case CharacterPatchField.AddFormula:
    case CharacterPatchField.BuyFormula: {
      return held === undefined ? undefined : FormulaRefusal.Known;
    }

    case CharacterPatchField.ArchiveFormula: {
      return held === undefined || held.archived ? FormulaRefusal.NotListed : undefined;
    }

    case CharacterPatchField.RestoreFormula: {
      return held?.archived === true ? undefined : FormulaRefusal.NotArchived;
    }

    default: {
      return patch satisfies never;
    }
  }
}

/** `document` with the formula list `formulas`. */
function withFormulas(document: CharacterDocument, formulas: ReadonlyArray<FormulaEntry>): CharacterDocument {
  return { ...document, build: { ...document.build, formulas } };
}

/** `document` with `entry` added; a formula the book already has is a caller's bug. */
function withEntry(document: CharacterDocument, entry: FormulaEntry): CharacterDocument {
  if (formulaFor(document, entry.item) !== undefined) {
    throw new TypeError(`The formula book already has ${entry.item}`);
  }

  return withFormulas(document, [...document.build.formulas, entry]);
}

/** `document` with the formula for `item` archived or restored; one the book lacks is a caller's bug. */
function withArchived(document: CharacterDocument, item: ContentId, archived: boolean): CharacterDocument {
  if (formulaFor(document, item) === undefined) {
    throw new TypeError(`The formula book has no ${item}`);
  }

  return withFormulas(
    document,
    document.build.formulas.map((formula) => (formula.item === item ? { ...formula, archived } : formula)),
  );
}

/** `document` with the cost of a purchase paid from its coins; no cost, or coins that don't cover it, is a caller's bug. */
function paid(document: CharacterDocument, { cost }: EditInputs): CharacterDocument {
  const coins = cost === undefined ? undefined : payCost(document.inventory.coins, cost);

  if (coins === undefined) {
    throw new TypeError('A bought formula needs the cost its caller works out, and coins that cover it');
  }

  return withCoins(document, coins);
}

/**
 * The document with the formula edit `patch` made. A purchase pays `inputs.cost` from the coins in the same edit, and
 * `apply` writes its ledger entry. A formula is archived, never removed (ADR-0062). The application guard decides
 * whether the character may.
 */
export function withFormulaEdit(
  document: CharacterDocument,
  patch: FormulaPatch,
  inputs: EditInputs,
): CharacterDocument {
  switch (patch.field) {
    case CharacterPatchField.AddFormula: {
      const entry =
        patch.feat === undefined
          ? { item: patch.item, source: FormulaSource.Manual, archived: false }
          : { item: patch.item, source: FormulaSource.Feat, feat: patch.feat, archived: false };

      return withEntry(document, entry);
    }

    case CharacterPatchField.StartFormulas: {
      const fresh = patch.items.filter(
        (item, index) => formulaFor(document, item) === undefined && patch.items.indexOf(item) === index,
      );

      return withFormulas(document, [
        ...document.build.formulas,
        ...fresh.map((item) => ({ item, source: FormulaSource.Book, archived: false })),
      ]);
    }

    case CharacterPatchField.BuyFormula: {
      return withEntry(paid(document, inputs), { item: patch.item, source: FormulaSource.Purchase, archived: false });
    }

    case CharacterPatchField.ArchiveFormula: {
      return withArchived(document, patch.item, true);
    }

    case CharacterPatchField.RestoreFormula: {
      return withArchived(document, patch.item, false);
    }

    default: {
      const unreachable: never = patch;
      throw new TypeError(`Unhandled formula edit: ${JSON.stringify(unreachable)}`);
    }
  }
}
