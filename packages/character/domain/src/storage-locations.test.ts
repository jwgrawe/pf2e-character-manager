import { describe, expect, test } from 'bun:test';

import { fixedClock } from '@pioneer/shared/kernel';

import { carriedBulk } from './bulk';
import { CharacterSchemaVersion } from './character-document-upgrades';
import { decodeCharacterDocument } from './character-document';
import { CharacterPatchField } from './character-patch';
import { addItem, CoinsSchema, EMPTY_INVENTORY, InventoryItemId, ItemQuantity } from './inventory';
import type { Inventory } from './inventory';
import { CarryState } from './item-carry';
import { KeyItemId } from './key-item-id';
import {
  addStorageLocation,
  moveCoins,
  moveLine,
  removeStorageLocation,
  renameStorageLocation,
  STORAGE_LOCATIONS_MAX,
  StorageLocationId,
  StorageLocationName,
  StorageProblem,
} from './storage-locations';
import type { Holdings, StorageResult } from './storage-locations';
import { storageEdit, StoragePatchField } from './storage-patch';
import { CharacterBuilder, ItemFixture, itemFixtureContent, itemFixtureId, PAST_DOCUMENTS } from './testing';

const content = itemFixtureContent();
const now = fixedClock('2026-12-17T12:00:00Z').now();

const BACKPACK = InventoryItemId.parse('11111111-1111-4111-8111-111111111111');
const ROPE = InventoryItemId.parse('22222222-2222-4222-8222-222222222222');
const SWORD = InventoryItemId.parse('33333333-3333-4333-8333-333333333333');
const ARROWS = InventoryItemId.parse('44444444-4444-4444-8444-444444444444');
const SPLIT = InventoryItemId.parse('55555555-5555-4555-8555-555555555555');
const HOUSE = StorageLocationId.parse('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
const SHIP = StorageLocationId.parse('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

const one = ItemQuantity.parse(1);

/** A worn backpack holding a rope, an invested, held longsword and 50 arrows, and 20 gp. */
function carried(): Inventory {
  let inventory = addItem(EMPTY_INVENTORY, { id: BACKPACK, item: itemFixtureId(ItemFixture.Backpack), quantity: one, container: undefined });
  inventory = addItem(inventory, { id: ROPE, item: itemFixtureId(ItemFixture.Rope), quantity: one, container: BACKPACK });
  inventory = addItem(inventory, { id: SWORD, item: itemFixtureId(ItemFixture.Longsword), quantity: one, container: undefined });
  inventory = addItem(inventory, { id: ARROWS, item: itemFixtureId(ItemFixture.Arrows), quantity: ItemQuantity.parse(50), container: undefined });

  return {
    ...inventory,
    items: inventory.items.map((line) =>
      line.id === SWORD ? { ...line, carry: { state: CarryState.Held, hands: one as never }, invested: true as const } : line.id === BACKPACK ? { ...line, carry: { state: CarryState.Worn } } : line,
    ),
    coins: CoinsSchema.parse({ gp: 20 }),
  };
}

function holdings(): Holdings {
  return { inventory: carried(), storage: [] };
}

/** The holdings a result leaves, failing the test when it was refused. */
function held(result: StorageResult): Holdings {
  if (result.problem !== undefined) {
    throw new Error(`refused: ${result.problem}`);
  }

  return result.holdings;
}

function withHouse(): Holdings {
  return held(addStorageLocation(holdings(), HOUSE, StorageLocationName.parse('House in Absalom')));
}

describe('storage locations', () => {
  test('are added, renamed and removed once empty', () => {
    const house = withHouse();
    expect(house.storage.map((each) => each.name)).toStrictEqual(['House in Absalom'] as never);

    const renamed = held(renameStorageLocation(house, HOUSE, StorageLocationName.parse('Townhouse')));
    expect(renamed.storage[0]?.name).toBe('Townhouse' as never);

    expect(held(removeStorageLocation(renamed, HOUSE)).storage).toStrictEqual([]);
  });

  test('refuses a second location with the same id, and more than the most', () => {
    expect(addStorageLocation(withHouse(), HOUSE, StorageLocationName.parse('Again')).problem).toBe(StorageProblem.LocationExists);

    let many: Holdings = holdings();

    for (let index = 0; index < STORAGE_LOCATIONS_MAX; index += 1) {
      const id = StorageLocationId.parse(`00000000-0000-4000-8000-${String(index).padStart(12, '0')}`);
      many = held(addStorageLocation(many, id, StorageLocationName.parse(`Place ${index}`)));
    }

    expect(addStorageLocation(many, HOUSE, StorageLocationName.parse('One more')).problem).toBe(StorageProblem.TooManyLocations);
  });

  test('refuses removing a location that still holds items or coins', () => {
    const stored = held(moveCoins(withHouse(), { to: HOUSE, coins: CoinsSchema.parse({ gp: 1 }) }));

    expect(removeStorageLocation(stored, HOUSE).problem).toBe(StorageProblem.NotEmpty);
    expect(removeStorageLocation(stored, SHIP).problem).toBe(StorageProblem.NoLocation);
  });
});

describe('moving items between the character and storage', () => {
  test('a container goes with what it holds, arrives stowed and takes its Bulk off the character', () => {
    const before = withHouse();
    const after = held(moveLine(before, { id: BACKPACK, to: HOUSE }));
    const house = after.storage[0]?.inventory;

    expect(after.inventory.items.map((each) => each.id)).toStrictEqual([SWORD, ARROWS]);
    expect(house?.items.map((each) => [each.id, each.container, each.carry.state])).toStrictEqual([
      [BACKPACK, undefined, CarryState.Stowed],
      [ROPE, BACKPACK, CarryState.Stowed],
    ]);
    // The worn backpack weighs nothing and ignores the light rope, so the character's Bulk is unchanged.
    expect(carriedBulk(after.inventory, content)).toBe(carriedBulk(before.inventory, content));
  });

  test('a stored item adds no Bulk to the character', () => {
    const before = withHouse();
    const after = held(moveLine(before, { id: SWORD, to: HOUSE }));

    // A longsword is 1 Bulk: ten light.
    expect(carriedBulk(before.inventory, content) - carriedBulk(after.inventory, content)).toBe(10);
  });

  test('an invested item stops being invested when it is stored, and is the same line when brought back', () => {
    const stored = held(moveLine(withHouse(), { id: SWORD, to: HOUSE }));
    const line = stored.storage[0]?.inventory.items[0];

    expect(line?.id).toBe(SWORD);
    expect(line?.invested).toBeUndefined();

    const back = held(moveLine(stored, { id: SWORD, from: HOUSE }));
    expect(back.inventory.items.at(-1)).toStrictEqual({ ...line, carry: { state: CarryState.Stowed } } as never);
    expect(back.storage[0]?.inventory.items).toStrictEqual([]);
  });

  test('moves between two locations', () => {
    const both = held(addStorageLocation(withHouse(), SHIP, StorageLocationName.parse('Ship')));
    const inHouse = held(moveLine(both, { id: SWORD, to: HOUSE }));
    const onShip = held(moveLine(inHouse, { id: SWORD, from: HOUSE, to: SHIP }));

    expect(onShip.storage.map((each) => each.inventory.items.map((line) => line.id))).toStrictEqual([[], [SWORD]]);
  });

  test('splits part of a line off to the place it goes, keeping the rest where it was', () => {
    const split = held(moveLine(withHouse(), { id: ARROWS, to: HOUSE, quantity: ItemQuantity.parse(20), splitId: SPLIT }));

    expect(split.inventory.items.find((each) => each.id === ARROWS)?.quantity).toBe(ItemQuantity.parse(30));
    expect(split.storage[0]?.inventory.items.map((each) => [each.id, each.item, each.quantity])).toStrictEqual([
      [SPLIT, itemFixtureId(ItemFixture.Arrows), ItemQuantity.parse(20)],
    ]);
  });

  test('refuses a split with no id, of more than the line, of a container that holds items, or to a taken id', () => {
    const house = withHouse();

    expect(moveLine(house, { id: ARROWS, to: HOUSE, quantity: ItemQuantity.parse(20) }).problem).toBe(StorageProblem.BadQuantity);
    expect(moveLine(house, { id: ARROWS, to: HOUSE, quantity: ItemQuantity.parse(60), splitId: SPLIT }).problem).toBe(StorageProblem.BadQuantity);
    expect(moveLine(house, { id: ARROWS, to: HOUSE, quantity: ItemQuantity.parse(20), splitId: ROPE }).problem).toBe(StorageProblem.IdTaken);

    const twoPacks = { ...house, inventory: { ...house.inventory, items: house.inventory.items.map((each) => (each.id === BACKPACK ? { ...each, quantity: ItemQuantity.parse(2) } : each)) } };
    expect(moveLine(twoPacks, { id: BACKPACK, to: HOUSE, quantity: one, splitId: SPLIT }).problem).toBe(StorageProblem.SplitContainer);
  });

  test('refuses a line that is not there, a move to the same place, an unknown location and a key item', () => {
    const house = withHouse();

    expect(moveLine(house, { id: SWORD, from: HOUSE }).problem).toBe(StorageProblem.NoLine);
    expect(moveLine(house, { id: SWORD, from: HOUSE, to: HOUSE }).problem).toBe(StorageProblem.SamePlace);
    expect(moveLine(house, { id: SWORD, to: SHIP }).problem).toBe(StorageProblem.NoLocation);

    const keyed = {
      ...house,
      inventory: { ...house.inventory, items: house.inventory.items.map((each) => (each.id === SWORD ? { ...each, keyItem: KeyItemId.parse('cccccccc-cccc-4ccc-8ccc-cccccccccccc') } : each)) },
    };
    expect(moveLine(keyed, { id: SWORD, to: HOUSE }).problem).toBe(StorageProblem.KeyItem);
  });

  test('moves coins to and from a location, and refuses more than the purse holds', () => {
    const stored = held(moveCoins(withHouse(), { to: HOUSE, coins: CoinsSchema.parse({ gp: 15 }) }));

    expect(stored.inventory.coins.gp).toBe(5 as never);
    expect(stored.storage[0]?.inventory.coins.gp).toBe(15 as never);
    expect(moveCoins(stored, { to: HOUSE, coins: CoinsSchema.parse({ gp: 6 }) }).problem).toBe(StorageProblem.ShortCoins);
    expect(held(moveCoins(stored, { from: HOUSE, coins: CoinsSchema.parse({ gp: 15 }) })).inventory.coins.gp).toBe(20 as never);
  });
});

describe('storage edits on a character', () => {
  test('are applied as patches, kept valid, and coins moved out are a transfer in the ledger', () => {
    const base = new CharacterBuilder().named('Merisiel').build();
    const stocked = base.withInventory(carried(), now);
    const name = StorageLocationName.parse('Ship');

    const withShip = stocked.apply({ field: CharacterPatchField.AddStorageLocation, id: SHIP, name }, now);
    const stored = withShip.apply({ field: CharacterPatchField.RelocateItem, id: SWORD, to: SHIP }, now);
    const paid = stored.apply({ field: CharacterPatchField.RelocateCoins, to: SHIP, coins: CoinsSchema.parse({ gp: 5 }) }, now);

    expect(paid.document.storage.map((each) => each.inventory.items.length)).toStrictEqual([1]);
    expect(paid.document.inventory.coins.gp).toBe(15 as never);
    expect(paid.document.inventory.ledger.at(-1)?.reason).toBe('transfer' as never);
  });

  test('a refused edit throws when applied, and `storageEdit` names why first', () => {
    const character = new CharacterBuilder().named('Merisiel').build();
    const patch = { field: StoragePatchField.RemoveStorageLocation, id: HOUSE } as const;

    expect(storageEdit(character.document, patch).problem).toBe(StorageProblem.NoLocation);
    expect(() => character.apply(patch, now)).toThrow('no-location');
  });

  test('a version 30 document reads as keeping nothing in storage', () => {
    const upgraded = decodeCharacterDocument(PAST_DOCUMENTS.get(CharacterSchemaVersion.parse(30)));

    expect(upgraded.storage).toStrictEqual([]);
  });
});
