import { message } from '@pioneer/shared/kernel';
import type { MessageDescriptor } from '@pioneer/shared/kernel';

import { investItem } from './inventory';
import type { Inventory, InventoryItemId } from './inventory';
import type { InvestedCount } from './item-carry';

/** What re-investing changed: the inventory after it, the items taken off and the items put on, in inventory order. */
export interface Reinvestment {
  readonly inventory: Inventory;
  readonly off: ReadonlyArray<InventoryItemId>;
  readonly on: ReadonlyArray<InventoryItemId>;
}

/** Why a set of invested items is refused, and the item it was found at; none when the set as a whole is too big. */
export interface ReinvestRefusal {
  readonly item: InventoryItemId | undefined;
  readonly message: MessageDescriptor;
}

export type ReinvestOutcome = { readonly reinvestment: Reinvestment } | { readonly refusal: ReinvestRefusal };

/** The first reason `wanted` cannot be the invested items of `inventory`, if any. */
function refusalOf(
  inventory: Inventory,
  wanted: ReadonlyArray<InventoryItemId>,
  max: InvestedCount,
): ReinvestRefusal | undefined {
  const held = new Set(inventory.items.map(({ id }) => id));
  const seen = new Set<InventoryItemId>();

  for (const item of wanted) {
    if (!held.has(item)) {
      return { item, message: message('character.validation.investedItemNotHeld') };
    }

    if (seen.has(item)) {
      return { item, message: message('character.validation.investedItemRepeated') };
    }

    seen.add(item);
  }

  return wanted.length > max
    ? { item: undefined, message: message('character.validation.investmentFull', { maximum: max }) }
    : undefined;
}

/** `inventory` with each of `ids` invested, or taken off. */
function withInvested(inventory: Inventory, ids: ReadonlyArray<InventoryItemId>, invested: boolean): Inventory {
  let next = inventory;

  for (const id of ids) {
    next = investItem(next, id, invested);
  }

  return next;
}

/**
 * `wanted` as the invested items of `inventory`, which daily preparations lets the player choose (ADR-0037): the
 * items invested that are not in it come off and the ones in it that are not invested go on. Refuses an item the
 * inventory does not hold, an item named twice and more items than `max`, so the set is never partly applied.
 */
export function reinvest(
  inventory: Inventory,
  wanted: ReadonlyArray<InventoryItemId>,
  max: InvestedCount,
): ReinvestOutcome {
  const refusal = refusalOf(inventory, wanted, max);

  if (refusal !== undefined) {
    return { refusal };
  }

  const keep = new Set(wanted);
  const off = inventory.items.flatMap(({ id, invested }) => (invested === true && !keep.has(id) ? [id] : []));
  const on = inventory.items.flatMap(({ id, invested }) => (invested !== true && keep.has(id) ? [id] : []));

  return { reinvestment: { inventory: withInvested(withInvested(inventory, off, false), on, true), off, on } };
}
