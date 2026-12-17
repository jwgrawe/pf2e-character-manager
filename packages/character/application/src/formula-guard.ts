import {
  buildRanks,
  CharacterPatchField,
  CORE_FORMULA_GRANTS,
  featFormulasFull,
  formulaFor,
  FormulaGrantRefusal,
  formulaGrantRefusal,
  formulaPrice,
  FormulaRefusal,
  formulaRefusal,
  heldGrantFeats,
  isStartingFormula,
  itemContent,
  slotContent,
  trainedInCrafting,
} from '@pioneer/character/domain';
import type { Character, FormulaPatch } from '@pioneer/character/domain';
import type { ContentRegistry } from '@pioneer/rules/rule-elements';
import { ContentKind } from '@pioneer/rules/sdk';
import type { ContentId, CopperValue, EntrySlug } from '@pioneer/rules/sdk';
import { message, ValidationError } from '@pioneer/shared/kernel';
import type { MessageDescriptor } from '@pioneer/shared/kernel';

/** The starting-book edit. */
type StartFormulasPatch = Extract<FormulaPatch, { readonly field: typeof CharacterPatchField.StartFormulas }>;

const REFUSALS: Readonly<Record<FormulaRefusal, MessageDescriptor>> = {
  [FormulaRefusal.Known]: message('character.validation.formulaKnown'),
  [FormulaRefusal.NotListed]: message('character.validation.formulaNotListed'),
  [FormulaRefusal.NotArchived]: message('character.validation.formulaNotArchived'),
};

const GRANT_REFUSALS: Readonly<Record<FormulaGrantRefusal, MessageDescriptor>> = {
  [FormulaGrantRefusal.NoGrant]: message('character.validation.formulaFeatNoGrant'),
  [FormulaGrantRefusal.NotTaken]: message('character.validation.formulaFeatNotTaken'),
  [FormulaGrantRefusal.WrongItem]: message('character.validation.formulaFeatWrongItem'),
  [FormulaGrantRefusal.Full]: message('character.validation.formulaFeatFull'),
};

/** An edit refused for `reason`, blamed on the patch's item. */
function refused(reason: MessageDescriptor, field = 'item'): ValidationError {
  return new ValidationError([{ path: ['patch', field], message: reason }]);
}

/** What a formula for `item` costs, refused when no loaded pack has the item or it is past the price table. */
export function formulaCost(registry: ContentRegistry, item: ContentId): CopperValue {
  const entry = itemContent(registry).get(item);

  if (entry === undefined) {
    throw refused(message('character.validation.formulaUnknownItem'));
  }

  const price = formulaPrice(entry.level);

  if (price === undefined) {
    throw refused(message('character.validation.formulaNotForSale'));
  }

  return price;
}

/** The roll option of the feat `feat`, when a loaded pack has it. */
function featSlug(registry: ContentRegistry, feat: ContentId): EntrySlug | undefined {
  return registry.packs
    .flatMap((pack) => pack.otherEntries)
    .find((entry) => entry.kind === ContentKind.Feat && entry.id === feat)?.slug;
}

/** Refuses a formula a feat adds that the feat's grant does not allow: not taken, not its kind of item or all picked. */
function assertFeatGrantAllowed(
  character: Character,
  registry: ContentRegistry,
  { item, feat }: { readonly item: ContentId; readonly feat: ContentId },
): void {
  const slug = featSlug(registry, feat);
  const entry = itemContent(registry).get(item);

  if (slug === undefined || entry === undefined) {
    throw refused(GRANT_REFUSALS[FormulaGrantRefusal.NoGrant], 'feat');
  }

  const held = heldGrantFeats(CORE_FORMULA_GRANTS, character.document, slotContent(registry));

  const refusal = formulaGrantRefusal(CORE_FORMULA_GRANTS, {
    document: character.document,
    feat,
    slug,
    item: entry,
    held,
  });

  if (refusal !== undefined) {
    throw refused(GRANT_REFUSALS[refusal], 'feat');
  }
}

/** Refuses a starting book for a character not trained in Crafting, or one naming an item the rules do not give it. */
function assertStartAllowed(character: Character, registry: ContentRegistry, items: ReadonlyArray<ContentId>): void {
  if (!trainedInCrafting(buildRanks(character.document, slotContent(registry)))) {
    throw refused(message('character.validation.formulaStartUntrained'), 'items');
  }

  const content = itemContent(registry);

  const listed = (item: ContentId): boolean => {
    const entry = content.get(item);

    return entry !== undefined && isStartingFormula(CORE_FORMULA_GRANTS, entry);
  };

  if (!items.every((item) => listed(item))) {
    throw refused(message('character.validation.formulaStartNotListed'), 'items');
  }
}

/** Refuses restoring a formula a feat taught while the feat's other formulas already fill what it grants. */
function assertRestoreAllowed(character: Character, registry: ContentRegistry, item: ContentId): void {
  const formula = formulaFor(character.document, item);
  const slug = formula?.feat === undefined ? undefined : featSlug(registry, formula.feat);

  if (
    formula?.feat !== undefined &&
    slug !== undefined &&
    featFormulasFull(CORE_FORMULA_GRANTS, { document: character.document, feat: formula.feat, slug })
  ) {
    throw refused(GRANT_REFUSALS[FormulaGrantRefusal.Full], 'feat');
  }
}

/** Refuses a starting book that is all held already, or that a character untrained in Crafting or naming unlisted items can't have. */
function assertStartFormulas(character: Character, registry: ContentRegistry, patch: StartFormulasPatch): void {
  const refusal = formulaRefusal(character.document, patch);

  if (refusal !== undefined) {
    throw refused(REFUSALS[refusal], 'items');
  }

  assertStartAllowed(character, registry, patch.items);
}

/** Refuses an add or a buy of an item no loaded pack has. */
function assertItemKnown(registry: ContentRegistry, item: ContentId): void {
  if (itemContent(registry).get(item) === undefined) {
    throw refused(message('character.validation.formulaUnknownItem'));
  }
}

/** Refuses the edits a feat's cap bears on: a formula added from a feat, and a feat's formula restored. */
function assertFeatEdit(character: Character, registry: ContentRegistry, patch: FormulaPatch): void {
  if (patch.field === CharacterPatchField.AddFormula && patch.feat !== undefined) {
    assertFeatGrantAllowed(character, registry, { item: patch.item, feat: patch.feat });
  } else if (patch.field === CharacterPatchField.RestoreFormula) {
    assertRestoreAllowed(character, registry, patch.item);
  }
}

/**
 * Refuses a formula edit the character can't make: an item no loaded pack has, a formula the book has already, one it
 * lacks or has archived, one not archived, a buy past the price table, a formula from a feat the character lacks or past
 * what the feat grants, and a starting book for a character untrained in Crafting or with items the rules don't give
 * it. Whether the coins cover a purchase is checked with its cost (`editInputs`).
 */
export function assertFormulaAllowed(character: Character, registry: ContentRegistry, patch: FormulaPatch): void {
  if (patch.field === CharacterPatchField.StartFormulas) {
    assertStartFormulas(character, registry, patch);

    return;
  }

  if (patch.field === CharacterPatchField.AddFormula || patch.field === CharacterPatchField.BuyFormula) {
    assertItemKnown(registry, patch.item);
  }

  const refusal = formulaRefusal(character.document, patch);

  if (refusal !== undefined) {
    throw refused(REFUSALS[refusal]);
  }

  assertFeatEdit(character, registry, patch);

  if (patch.field === CharacterPatchField.BuyFormula) {
    formulaCost(registry, patch.item);
  }
}
