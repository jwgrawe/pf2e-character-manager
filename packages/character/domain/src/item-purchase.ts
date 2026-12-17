import type { CopperValue } from '@pioneer/rules/sdk';
import type { UserId } from '@pioneer/shared/kernel';

import { CharacterPatchField } from './character-patch';
import type { CharacterPatch, KitPatch } from './character-patch';
import type { CraftedItem } from './crafting-fields';
import type { CustomEffectId } from './custom-effect-schema';
import { addItem, EditLine, moveItem, removeItem, renameItem, setCustomItemBulk, setItemQuantity } from './inventory';
import type { Inventory, InventoryItemId, NewItem } from './inventory';
import type { OverrideId, OverrideRole } from './override-schema';
import { payCost } from './purse';
import type { RuleLimits } from './rule-limits';

/**
 * What the caller works out for an edit: the id an added item takes, the lines an added kit expands into (`kitItems`),
 * what a purchase costs (`purchaseCost`), and whether a slot edit is a repertoire swap (`countsAsSwap`).
 */
export interface EditInputs {
  readonly newItemId?: InventoryItemId | undefined;
  readonly kitItems?: ReadonlyArray<NewItem> | undefined;
  readonly cost?: CopperValue | undefined;
  /** The item a started crafting project makes, read from content: its level and price. */
  readonly craft?: CraftedItem | undefined;
  /** The slot edit is the level's repertoire swap, which it records (#594). */
  readonly countsAsSwap?: boolean | undefined;
  /** The user making an override edit, which it records as its author (#1127). */
  readonly actor?: UserId | undefined;
  /** What that user is to the character (#1131); absent reads as its player. */
  readonly actorRole?: OverrideRole | undefined;
  /** The id an added override takes. */
  readonly newOverrideId?: OverrideId | undefined;
  /** The id an added custom effect takes. */
  readonly newCustomEffectId?: CustomEffectId | undefined;
  /** The limits the table holds the inventory to; absent means the core rules' (ADR-0064). */
  readonly limits?: RuleLimits | undefined;
}

/** The edits that add an item from content: a gift, or a purchase. */
export type AddPatch = Extract<
  CharacterPatch,
  { readonly field: typeof CharacterPatchField.GiftItem | typeof CharacterPatchField.BuyItem }
>;

/** `inventory` with `cost` paid from its coins. A missing cost, or one the coins don't cover, is a caller's bug. */
function paid(inventory: Inventory, cost: CopperValue | undefined): Inventory {
  const coins = cost === undefined ? undefined : payCost(inventory.coins, cost);

  if (coins === undefined) {
    throw new TypeError('A purchase needs the cost its caller works out, and coins that cover it');
  }

  return { ...inventory, coins };
}

/**
 * `inventory` with the item `patch` adds, under the id the caller gave it; a purchase also pays its cost from the
 * coins in the same edit. A missing id, or a purchase with no cost or one the coins don't cover, is a caller's bug.
 */
export function withAddedItem(inventory: Inventory, patch: AddPatch, { newItemId, cost }: EditInputs): Inventory {
  if (newItemId === undefined) {
    throw new TypeError('An added item needs the id its caller gives it');
  }

  const { item, quantity, container } = patch;
  const added = addItem(inventory, { id: newItemId, item, quantity, container });

  return patch.field === CharacterPatchField.GiftItem ? added : paid(added, cost);
}

/**
 * `inventory` with the lines the caller expanded `patch`'s kit into; a purchase also pays the kit's cost from the coins
 * in the same edit. Missing lines, or a purchase with no cost or one the coins don't cover, is a caller's bug.
 */
export function withAddedKit(inventory: Inventory, patch: KitPatch, { kitItems, cost }: EditInputs): Inventory {
  if (kitItems === undefined) {
    throw new TypeError('An added kit needs the lines its caller expands it into');
  }

  let added = inventory;

  for (const line of kitItems) {
    added = addItem(added, line);
  }

  return patch.field === CharacterPatchField.GiftKit ? added : paid(added, cost);
}

/** The edits that change one line of the inventory by its id. */
export type LinePatch = Extract<
  CharacterPatch,
  {
    readonly field:
      | typeof CharacterPatchField.RemoveItem
      | typeof CharacterPatchField.SetItemQuantity
      | typeof CharacterPatchField.MoveItem
      | typeof CharacterPatchField.RenameItem
      | typeof CharacterPatchField.SetCustomItemBulk;
  }
>;

/** `inventory` with the line `patch` names changed. */
export function withLineEdit(inventory: Inventory, patch: LinePatch): Inventory {
  switch (patch.field) {
    case CharacterPatchField.RemoveItem: {
      return removeItem(inventory, patch.id);
    }

    case CharacterPatchField.SetItemQuantity: {
      return setItemQuantity(inventory, patch.id, patch.quantity);
    }

    case CharacterPatchField.MoveItem: {
      return moveItem(inventory, patch.id, patch.container);
    }

    case CharacterPatchField.RenameItem: {
      return renameItem(inventory, patch.id, patch.name);
    }

    case CharacterPatchField.SetCustomItemBulk: {
      return setCustomItemBulk(inventory, patch.id, patch.bulk);
    }

    default: {
      return patch satisfies never;
    }
  }
}

/** Which lines of the inventory `patch` may name: a removal either kind, a custom Bulk only a custom item. */
export function lineOf(patch: LinePatch): EditLine {
  switch (patch.field) {
    case CharacterPatchField.RemoveItem: {
      return EditLine.Either;
    }

    case CharacterPatchField.SetCustomItemBulk: {
      return EditLine.Custom;
    }

    case CharacterPatchField.SetItemQuantity:
    case CharacterPatchField.MoveItem:
    case CharacterPatchField.RenameItem: {
      return EditLine.Item;
    }

    default: {
      return patch satisfies never;
    }
  }
}
