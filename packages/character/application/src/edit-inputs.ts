import {
  canHoldCoins,
  canSimplify,
  CharacterPatchField,
  coinsValue,
  InventoryItemId,
  isCoinPatch,
  isCraftingPatch,
  isFormulaPatch,
  isKitPatch,
  itemContent,
  ItemQuantity,
  kitContent,
  kitItems,
  payCost,
  purchaseCost,
} from '@pioneer/character/domain';
import type {
  Character,
  CharacterPatch,
  CoinPatch,
  CraftingPatch,
  EditInputs,
  FormulaPatch,
  KitPatch,
} from '@pioneer/character/domain';
import type { ContentSource } from '@pioneer/rules/rule-elements';
import type { CopperValue } from '@pioneer/rules/sdk';
import { message, newId, ValidationError } from '@pioneer/shared/kernel';

import { craftedItem, craftingStartCost } from './crafting-guard';
import { formulaCost } from './formula-guard';

/** A fresh id for an item an edit adds. */
function newItemId(): InventoryItemId {
  return InventoryItemId.parse(newId());
}

/** A kit is bought one at a time, at its price. */
const ONE_KIT = ItemQuantity.parse(1);

/** Where a purchase the coins don't cover is refused, and why: an item's on its quantity, a kit's on the kit. */
interface Unaffordable {
  readonly field: string;
  readonly key: string;
}

const UNAFFORDABLE_ITEM: Unaffordable = { field: 'quantity', key: 'character.validation.cannotAfford' };
const UNAFFORDABLE_TAKE: Unaffordable = { field: 'coins', key: 'character.validation.cannotTakeCoins' };
const OVERFULL_PURSE: Unaffordable = { field: 'coins', key: 'character.validation.cannotHoldCoins' };
const NOTHING_TO_SIMPLIFY: Unaffordable = { field: 'coins', key: 'character.validation.nothingToSimplify' };
const UNAFFORDABLE_KIT: Unaffordable = { field: 'kit', key: 'character.validation.cannotAffordKit' };
const UNAFFORDABLE_FORMULA: Unaffordable = { field: 'item', key: 'character.validation.cannotAffordFormula' };
const UNAFFORDABLE_CRAFTING: Unaffordable = { field: 'item', key: 'character.validation.cannotAffordCrafting' };

/**
 * `cost`, once the character's coins are found to cover it; refused on its field, with its reason, when they are worth
 * less, so a character is never left in debt.
 */
function affordable(character: Character, cost: CopperValue, { field, key }: Unaffordable): CopperValue {
  if (payCost(character.document.inventory.coins, cost) === undefined) {
    throw new ValidationError([{ path: ['patch', field], message: message(key) }]);
  }

  return cost;
}

/** No inputs, once `allowed`; refused on its field, with its reason, when not. */
function refuseUnless(allowed: boolean, { field, key }: Unaffordable): EditInputs {
  if (!allowed) {
    throw new ValidationError([{ path: ['patch', field], message: message(key) }]);
  }

  return {};
}

/** The lines a kit edit adds, each with a fresh id (`kitItems`), and what a bought kit costs at its price. */
async function kitInputs(content: ContentSource, character: Character, patch: KitPatch): Promise<EditInputs> {
  const registry = await content.registry();
  const kit = kitContent(registry).get(patch.kit);

  if (kit === undefined) {
    throw new TypeError(`Kit ${patch.kit} passed the refusals but is not loaded`);
  }

  const lines = kitItems(kit.data, patch.container, newItemId);

  if (patch.field === CharacterPatchField.GiftKit) {
    return { kitItems: lines };
  }

  const cost = purchaseCost(kit.data.price, ONE_KIT);

  return { kitItems: lines, cost: affordable(character, cost, UNAFFORDABLE_KIT) };
}

/** A crafting edit's inputs: what a started project is made of, refused when the coins don't cover its materials; a finished one takes the id of its item. */
async function craftingInputs(content: ContentSource, character: Character, patch: CraftingPatch): Promise<EditInputs> {
  if (patch.field !== CharacterPatchField.StartCrafting) {
    return { newItemId: newItemId() };
  }

  const registry = await content.registry();
  affordable(character, craftingStartCost(registry, patch.item, patch.quantity), UNAFFORDABLE_CRAFTING);

  return { craft: craftedItem(registry, patch.item, patch.quantity) };
}

/** A formula or crafting edit's inputs: a bought formula's price, a started project's item, a made item's id. */
async function downtimeInputs(
  content: ContentSource,
  character: Character,
  patch: CraftingPatch | FormulaPatch,
): Promise<EditInputs> {
  if (isCraftingPatch(patch)) {
    return craftingInputs(content, character, patch);
  }

  return patch.field === CharacterPatchField.BuyFormula
    ? { cost: affordable(character, formulaCost(await content.registry(), patch.item), UNAFFORDABLE_FORMULA) }
    : {};
}

/** Coin edits that add no item: a take is refused when the purse is worth less, a gift when it cannot hold it, a simplify when no coin trades up. */
function coinInputs(character: Character, patch: CoinPatch): EditInputs {
  switch (patch.field) {
    case CharacterPatchField.TakeCoins: {
      affordable(character, coinsValue(patch.coins), UNAFFORDABLE_TAKE);

      return {};
    }

    case CharacterPatchField.GiftCoins: {
      return refuseUnless(canHoldCoins(character.document, patch.coins), OVERFULL_PURSE);
    }

    case CharacterPatchField.SimplifyCoins: {
      return refuseUnless(canSimplify(character.document.inventory.coins), NOTHING_TO_SIMPLIFY);
    }

    default: {
      return patch satisfies never;
    }
  }
}

/**
 * What `patch` needs worked out before it applies: a fresh id for an added item, the lines an added kit expands into,
 * each with a fresh id, and what a purchase costs, refused when the coins are worth less. Run after
 * `assertInventoryAllows`, so the item or kit is one a loaded pack has.
 */
export async function editInputs(
  content: ContentSource,
  character: Character,
  patch: CharacterPatch,
): Promise<EditInputs> {
  if (isKitPatch(patch)) {
    return kitInputs(content, character, patch);
  }

  if (isCoinPatch(patch)) {
    return coinInputs(character, patch);
  }

  if (isCraftingPatch(patch) || isFormulaPatch(patch)) {
    return downtimeInputs(content, character, patch);
  }

  if (patch.field !== CharacterPatchField.BuyItem) {
    return { newItemId: newItemId() };
  }

  const registry = await content.registry();
  const cost = purchaseCost(itemContent(registry).get(patch.item)?.data.price, patch.quantity);

  return { newItemId: newItemId(), cost: affordable(character, cost, UNAFFORDABLE_ITEM) };
}
