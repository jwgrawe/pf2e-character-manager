import {
  BatchRefusal,
  batchRefusal,
  CharacterPatchField,
  CORE_CRAFTING_RANKS,
  CORE_FORMULA_GRANTS,
  craftingMaterials,
  craftingOutcome,
  CraftingRefusal,
  craftingRefusal,
  CraftingResult,
  formulaFor,
  heldGrantFeats,
  inventoryRefusal,
  isLapsed,
  itemContent,
  ItemQuantity,
  payCost,
  purchaseCost,
  rankMeetsLevel,
  slotContent,
  storableLimits,
  TASK_LEVEL_MAX,
  TaskLevel,
} from '@pioneer/character/domain';
import type { Character, CraftedItem, CraftingPatch, RuleLimits } from '@pioneer/character/domain';
import type { ContentRegistry } from '@pioneer/rules/rule-elements';
import { ContentKind } from '@pioneer/rules/sdk';
import type { ContentId, CopperValue } from '@pioneer/rules/sdk';
import { message, ValidationError } from '@pioneer/shared/kernel';
import type { MessageDescriptor } from '@pioneer/shared/kernel';

const REFUSALS: Readonly<Record<CraftingRefusal, MessageDescriptor>> = {
  [CraftingRefusal.Busy]: message('character.validation.craftingBusy'),
  [CraftingRefusal.NoFormula]: message('character.validation.craftingNoFormula'),
  [CraftingRefusal.None]: message('character.validation.craftingNone'),
  [CraftingRefusal.NotSetUp]: message('character.validation.craftingNotSetUp'),
};

/** An item sold singly is sold "per one". */
const ONE_ITEM = ItemQuantity.parse(1);

const BATCH_REFUSALS: Readonly<Record<BatchRefusal, MessageDescriptor>> = {
  [BatchRefusal.NotBatch]: message('character.validation.craftingNotBatch'),
  [BatchRefusal.Size]: message('character.validation.craftingBatchSize'),
};

/** An edit refused for `reason`, blamed on `field` of the patch. */
function refused(field: string, reason: MessageDescriptor): ValidationError {
  return new ValidationError([{ path: ['patch', field], message: reason }]);
}

/**
 * The level and the price of `quantity` of `item`, a batch when none is asked for, refused when no loaded pack has it, it
 * has no price, its level is past a task's or the quantity is not a whole number of its batches.
 */
export function craftedItem(registry: ContentRegistry, item: ContentId, quantity?: ItemQuantity): CraftedItem {
  const entry = itemContent(registry).get(item);

  if (entry === undefined) {
    throw refused('item', message('character.validation.formulaUnknownItem'));
  }

  const batch = ItemQuantity.parse(entry.data.price?.per ?? ONE_ITEM);
  const made = quantity ?? batch;
  const price = purchaseCost(entry.data.price, made);

  if (price === 0 || entry.level > TASK_LEVEL_MAX) {
    throw refused('item', message('character.validation.craftingNotCraftable'));
  }

  const refusal = batchRefusal(batch, made);

  if (refusal !== undefined) {
    throw refused('quantity', BATCH_REFUSALS[refusal]);
  }

  return { level: TaskLevel.parse(entry.level), quantity: made, price };
}

/** What starting a project on `quantity` of `item` costs in raw materials: half their price. */
export function craftingStartCost(registry: ContentRegistry, item: ContentId, quantity?: ItemQuantity): CopperValue {
  return craftingMaterials(craftedItem(registry, item, quantity).price);
}

/** Refuses starting on an item whose only formula a feat taught and the character no longer has. */
function assertFormulaHeld(character: Character, registry: ContentRegistry, item: ContentId): void {
  const formula = formulaFor(character.document, item);

  if (formula?.feat === undefined) {
    return;
  }

  const slug = registry.packs
    .flatMap((pack) => pack.otherEntries)
    .find((entry) => entry.kind === ContentKind.Feat && entry.id === formula.feat)?.slug;

  const held = heldGrantFeats(CORE_FORMULA_GRANTS, character.document, slotContent(registry));

  if (isLapsed(CORE_FORMULA_GRANTS, slug, held)) {
    throw refused('item', message('character.validation.craftingFormulaLapsed'));
  }
}

/** Refuses finishing a project that could not be paid for, or made for want of room in the inventory. */
function assertFinishAllowed(character: Character, patch: CraftingPatch, limits: RuleLimits | undefined): void {
  const { crafting } = character.document.build;

  if (crafting === undefined || patch.field !== CharacterPatchField.FinishCrafting) {
    return;
  }

  const outcome = craftingOutcome(crafting, patch);

  if (outcome.result !== CraftingResult.Made) {
    return;
  }

  if (payCost(character.document.inventory.coins, outcome.pay) === undefined) {
    throw refused('degree', message('character.validation.cannotAffordCrafting'));
  }

  const full = inventoryRefusal(character.document.inventory, { item: crafting.item }, storableLimits(limits));

  if (full !== undefined) {
    throw refused('degree', full.message);
  }
}

/**
 * Refuses a crafting edit the character can't make: a second project, an item the book has no formula for, one no
 * loaded pack has or that has no price, one above the character's level, one that needs a higher rank in Crafting than
 * the character reports, no project to work on, finishing before the four days of setup, a finish the coins don't cover
 * and an item with no room in the inventory. Whether the coins cover the materials is checked with the cost
 * (`editInputs`).
 */
export function assertCraftingAllowed(
  character: Character,
  patch: CraftingPatch,
  { registry, limits }: { readonly registry: ContentRegistry; readonly limits: RuleLimits | undefined },
): void {
  const refusal = craftingRefusal(character.document, patch);

  if (refusal !== undefined) {
    throw refused('field', REFUSALS[refusal]);
  }

  if (patch.field === CharacterPatchField.StartCrafting) {
    const { level } = craftedItem(registry, patch.item, patch.quantity);

    assertFormulaHeld(character, registry, patch.item);

    if (level > character.document.level) {
      throw refused('item', message('character.validation.craftingTooHigh'));
    }

    if (!rankMeetsLevel(CORE_CRAFTING_RANKS, patch.rank, level)) {
      throw refused('rank', message('character.validation.craftingRankTooLow'));
    }
  }

  assertFinishAllowed(character, patch, limits);
}
