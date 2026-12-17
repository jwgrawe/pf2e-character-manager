import { Uuid } from '@pioneer/shared/kernel';
import type { ValueOf } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { CoinsSchema, EMPTY_INVENTORY, INVENTORY_ITEMS_MAX, InventoryItemId, InventorySchema, ItemQuantity } from './inventory';
import type { Coins, Inventory, InventoryItem } from './inventory';
import { STOWED } from './item-carry';
import { giveCoins, giveLine, lineWithContents, TransferRefusal } from './inventory-transfer';

/**
 * A place the character keeps things without carrying them: a house, a ship, a bank vault, a party's cart. Branded
 * apart from inventory lines, so a location can't be passed where an item is expected.
 */
export const StorageLocationId = Uuid.brand<'StorageLocationId'>();

export type StorageLocationId = z.infer<typeof StorageLocationId>;

export const STORAGE_LOCATION_NAME_MAX_LENGTH = 60;

/** The player's name for a storage location ("House in Absalom"). */
export const StorageLocationName = z
  .string()
  .trim()
  .min(1)
  .max(STORAGE_LOCATION_NAME_MAX_LENGTH)
  .brand<'StorageLocationName'>();

export type StorageLocationName = z.infer<typeof StorageLocationName>;

/** The most storage locations a character keeps. */
export const STORAGE_LOCATIONS_MAX = 20;

/**
 * One storage location: its name and what is kept there, an inventory of its own with its own coins. Nothing kept
 * there is carried, worn, held or invested, so it adds no Bulk and takes no investiture, and its items' rules are not
 * in play. Lines keep their ids, names, runes and contents, so an item brought back is the same item.
 */
export const StorageLocationSchema = z.strictObject({
  id: StorageLocationId,
  name: StorageLocationName,
  inventory: InventorySchema.default(EMPTY_INVENTORY),
});

export type StorageLocation = z.infer<typeof StorageLocationSchema>;

/**
 * The character's storage locations, each id once, at most `STORAGE_LOCATIONS_MAX`. Item ids are unique across the
 * character: no line is in two places at once (`storageIdIssues`).
 */
export const StorageSchema = z
  .array(StorageLocationSchema)
  .max(STORAGE_LOCATIONS_MAX)
  .readonly()
  .check((context) => {
    const ids = new Set(context.value.map((each) => each.id));

    if (ids.size !== context.value.length) {
      context.issues.push({ code: 'custom', input: context.value, message: 'Duplicate storage location id' });
    }
  });

export type Storage = z.infer<typeof StorageSchema>;

/** Where a line or coins are: on the character (undefined), or in one of its storage locations. */
export type Place = StorageLocationId | undefined;

/** Why a storage edit is refused. */
export const StorageProblem = {
  /** No storage location has that id. */
  NoLocation: 'no-location',
  /** A location with that id already exists. */
  LocationExists: 'location-exists',
  /** The character already keeps the most storage locations. */
  TooManyLocations: 'too-many-locations',
  /** A location still holds items or coins, so removing it would lose them. */
  NotEmpty: 'not-empty',
  /** The line is not where the move says it is. */
  NoLine: 'no-line',
  /** The move goes from a place to the same place. */
  SamePlace: 'same-place',
  /** A campaign's key item stays on the character who holds it. */
  KeyItem: 'key-item',
  /** The place the line goes to has no room for it and what it holds. */
  Full: 'full',
  /** More coins than the place holds, in some denomination. */
  ShortCoins: 'short-coins',
  /** Part of a line is moved, but the line holds other items, which can't be split between two places. */
  SplitContainer: 'split-container',
  /** Part of a line is moved, but more than the line has, or with no id for the part moved. */
  BadQuantity: 'bad-quantity',
  /** The id given to the part moved is taken by another line. */
  IdTaken: 'id-taken',
} as const;

export type StorageProblem = ValueOf<typeof StorageProblem>;

const TRANSFER_PROBLEMS: Readonly<Record<TransferRefusal, StorageProblem>> = {
  [TransferRefusal.NoLine]: StorageProblem.NoLine,
  [TransferRefusal.KeyItem]: StorageProblem.KeyItem,
  [TransferRefusal.Full]: StorageProblem.Full,
  [TransferRefusal.ShortCoins]: StorageProblem.ShortCoins,
};

/** What a storage edit reads and writes: the carried inventory and the storage locations. */
export interface Holdings {
  readonly inventory: Inventory;
  readonly storage: Storage;
}

/** Holdings after an edit, or the reason it is refused. */
export type StorageResult = { readonly problem: undefined; readonly holdings: Holdings } | { readonly problem: StorageProblem };

function refused(problem: StorageProblem): StorageResult {
  return { problem };
}

function done(holdings: Holdings): StorageResult {
  return { problem: undefined, holdings };
}

/** The location `id`, if the character keeps it. */
export function storageLocation(storage: Storage, id: StorageLocationId): StorageLocation | undefined {
  return storage.find((each) => each.id === id);
}

/** The inventory at `place`: the carried one, or a location's; undefined for a location the character doesn't keep. */
export function inventoryAt(holdings: Holdings, place: Place): Inventory | undefined {
  return place === undefined ? holdings.inventory : storageLocation(holdings.storage, place)?.inventory;
}

/** `holdings` with `inventory` at `place`. */
function withInventoryAt(holdings: Holdings, place: Place, inventory: Inventory): Holdings {
  if (place === undefined) {
    return { ...holdings, inventory };
  }

  return { ...holdings, storage: holdings.storage.map((each) => (each.id === place ? { ...each, inventory } : each)) };
}

/** Whether `inventory` holds nothing: no items, no imported custom items and no coins. */
function isEmpty({ items, customItems, coins }: Inventory): boolean {
  return items.length === 0 && customItems.length === 0 && Object.values(coins).every((amount) => amount === 0);
}

/** Every line id the character has, carried or stored. */
function allLineIds(holdings: Holdings): ReadonlySet<InventoryItemId> {
  return new Set([
    ...holdings.inventory.items.map((each) => each.id),
    ...holdings.inventory.customItems.map((each) => each.id),
    ...holdings.storage.flatMap(({ inventory }) => [...inventory.items.map((each) => each.id), ...inventory.customItems.map((each) => each.id)]),
  ]);
}

/** A new, empty storage location named `name`. */
export function addStorageLocation(holdings: Holdings, id: StorageLocationId, name: StorageLocationName): StorageResult {
  if (storageLocation(holdings.storage, id) !== undefined) {
    return refused(StorageProblem.LocationExists);
  }

  if (holdings.storage.length >= STORAGE_LOCATIONS_MAX) {
    return refused(StorageProblem.TooManyLocations);
  }

  return done({ ...holdings, storage: [...holdings.storage, { id, name, inventory: EMPTY_INVENTORY }] });
}

/** The location `id` renamed. */
export function renameStorageLocation(holdings: Holdings, id: StorageLocationId, name: StorageLocationName): StorageResult {
  if (storageLocation(holdings.storage, id) === undefined) {
    return refused(StorageProblem.NoLocation);
  }

  return done({ ...holdings, storage: holdings.storage.map((each) => (each.id === id ? { ...each, name } : each)) });
}

/** The location `id` taken off, once it is empty: what it holds is moved out first, so nothing is lost. */
export function removeStorageLocation(holdings: Holdings, id: StorageLocationId): StorageResult {
  const location = storageLocation(holdings.storage, id);

  if (location === undefined) {
    return refused(StorageProblem.NoLocation);
  }

  if (!isEmpty(location.inventory)) {
    return refused(StorageProblem.NotEmpty);
  }

  return done({ ...holdings, storage: holdings.storage.filter((each) => each.id !== id) });
}

/** One line, or part of it, moved from one place to another. */
export interface LineMove {
  readonly id: InventoryItemId;
  readonly from?: Place;
  readonly to?: Place;
  /** How many to move; the whole line when absent or equal to its quantity. */
  readonly quantity?: ItemQuantity | undefined;
  /** The id of the part moved when only part of the line moves. */
  readonly splitId?: InventoryItemId | undefined;
}

/** `line` as the part of it split off to another place: stowed loose, not invested, with `quantity` of it. */
function splitOff(line: InventoryItem, id: InventoryItemId, quantity: ItemQuantity): InventoryItem {
  const { invested: _invested, container: _container, keyItem: _key, ...rest } = line;

  return { ...rest, id, quantity, carry: STOWED };
}

/** Part of the line `move.id` split off and put loose at `move.to`; the rest stays where it was. */
function moveSplit(holdings: Holdings, move: LineMove, source: Inventory, target: Inventory): StorageResult {
  const line = source.items.find((each) => each.id === move.id);

  if (line === undefined) {
    return refused(StorageProblem.NoLine);
  }

  const quantity = move.quantity ?? line.quantity;

  if (quantity > line.quantity || move.splitId === undefined) {
    return refused(StorageProblem.BadQuantity);
  }

  if (line.keyItem !== undefined) {
    return refused(StorageProblem.KeyItem);
  }

  if (lineWithContents(source.items, line.id).length > 1) {
    return refused(StorageProblem.SplitContainer);
  }

  if (allLineIds(holdings).has(move.splitId)) {
    return refused(StorageProblem.IdTaken);
  }

  if (target.items.length + 1 > INVENTORY_ITEMS_MAX) {
    return refused(StorageProblem.Full);
  }

  const left = ItemQuantity.parse(line.quantity - quantity);
  const after = { ...source, items: source.items.map((each) => (each.id === line.id ? { ...each, quantity: left } : each)) };
  const received = { ...target, items: [...target.items, splitOff(line, move.splitId, quantity)] };

  return done(withInventoryAt(withInventoryAt(holdings, move.from, after), move.to, received));
}

/**
 * The line `move.id`, with everything inside it, moved from `move.from` to `move.to` (undefined is the character): it
 * arrives stowed loose and not invested, keeping its id, name, runes and contents. With a `quantity` below the line's,
 * that many are split off as a new line (`splitId`) instead, which only a line holding nothing can be.
 */
export function moveLine(holdings: Holdings, move: LineMove): StorageResult {
  if (move.from === move.to) {
    return refused(StorageProblem.SamePlace);
  }

  const source = inventoryAt(holdings, move.from);
  const target = inventoryAt(holdings, move.to);

  if (source === undefined || target === undefined) {
    return refused(StorageProblem.NoLocation);
  }

  const line = source.items.find((each) => each.id === move.id);

  if (line !== undefined && move.quantity !== undefined && move.quantity > line.quantity) {
    return refused(StorageProblem.BadQuantity);
  }

  if (line !== undefined && move.quantity !== undefined && move.quantity < line.quantity) {
    return moveSplit(holdings, move, source, target);
  }

  const moved = giveLine(source, target, move.id);

  if (moved.refusal !== undefined) {
    return refused(TRANSFER_PROBLEMS[moved.refusal]);
  }

  return done(withInventoryAt(withInventoryAt(holdings, move.from, moved.giver), move.to, moved.recipient));
}

/** Coins moved between two places, denomination by denomination. */
export interface CoinMove {
  readonly from?: Place;
  readonly to?: Place;
  readonly coins: Coins;
}

/** `move.coins` taken from the purse at `move.from` and put in the one at `move.to`. */
export function moveCoins(holdings: Holdings, move: CoinMove): StorageResult {
  if (move.from === move.to) {
    return refused(StorageProblem.SamePlace);
  }

  const source = inventoryAt(holdings, move.from);
  const target = inventoryAt(holdings, move.to);

  if (source === undefined || target === undefined) {
    return refused(StorageProblem.NoLocation);
  }

  const moved = giveCoins(source, target, CoinsSchema.parse(move.coins));

  if (moved.refusal !== undefined) {
    return refused(TRANSFER_PROBLEMS[moved.refusal]);
  }

  return done(withInventoryAt(withInventoryAt(holdings, move.from, moved.giver), move.to, moved.recipient));
}
