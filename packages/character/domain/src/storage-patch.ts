import * as z from 'zod';

import type { CharacterDocument } from './character-document';
import type { CharacterPatch, CharacterPatchField } from './character-patch';
import { CoinsSchema, InventoryItemId, ItemQuantity } from './inventory';
import {
  addStorageLocation,
  moveCoins,
  moveLine,
  removeStorageLocation,
  renameStorageLocation,
  StorageLocationId,
  StorageLocationName,
} from './storage-locations';
import type { StorageResult } from './storage-locations';

/** The edits of the character's storage locations and what is kept in them. */
export const StoragePatchField = {
  /** A new, empty storage location ("House in Absalom"). */
  AddStorageLocation: 'addStorageLocation',
  RenameStorageLocation: 'renameStorageLocation',
  /** An empty storage location taken off. */
  RemoveStorageLocation: 'removeStorageLocation',
  /** A line, with what it holds, or part of it, moved between the character and its storage locations. */
  RelocateItem: 'relocateItem',
  /** Coins moved between the character's purse and a storage location's. */
  RelocateCoins: 'relocateCoins',
} as const;

/** What the storage edits carry, for the patch schema to list beside the others. `from` / `to` absent is the character. */
export const StoragePatchSchemas = [
  z.object({ field: z.literal(StoragePatchField.AddStorageLocation), id: StorageLocationId, name: StorageLocationName }),
  z.object({ field: z.literal(StoragePatchField.RenameStorageLocation), id: StorageLocationId, name: StorageLocationName }),
  z.object({ field: z.literal(StoragePatchField.RemoveStorageLocation), id: StorageLocationId }),
  z.object({
    field: z.literal(StoragePatchField.RelocateItem),
    id: InventoryItemId,
    from: StorageLocationId.optional(),
    to: StorageLocationId.optional(),
    quantity: ItemQuantity.optional(),
    splitId: InventoryItemId.optional(),
  }),
  z.object({
    field: z.literal(StoragePatchField.RelocateCoins),
    from: StorageLocationId.optional(),
    to: StorageLocationId.optional(),
    coins: CoinsSchema,
  }),
] as const;

/** The edits of the character's storage locations. */
export type StoragePatch = Extract<CharacterPatch, { readonly field: (typeof StoragePatchField)[keyof typeof StoragePatchField] }>;

const FIELDS: ReadonlySet<CharacterPatchField> = new Set<CharacterPatchField>(Object.values(StoragePatchField));

/** Whether `patch` edits the storage locations (`StoragePatch`). */
export function isStoragePatch(patch: CharacterPatch): patch is StoragePatch {
  return FIELDS.has(patch.field);
}

/** What `patch` does to the document's carried inventory and storage locations, or why it is refused. */
export function storageEdit(document: CharacterDocument, patch: StoragePatch): StorageResult {
  const holdings = { inventory: document.inventory, storage: document.storage };

  switch (patch.field) {
    case StoragePatchField.AddStorageLocation: {
      return addStorageLocation(holdings, patch.id, patch.name);
    }

    case StoragePatchField.RenameStorageLocation: {
      return renameStorageLocation(holdings, patch.id, patch.name);
    }

    case StoragePatchField.RemoveStorageLocation: {
      return removeStorageLocation(holdings, patch.id);
    }

    case StoragePatchField.RelocateItem: {
      return moveLine(holdings, patch);
    }

    case StoragePatchField.RelocateCoins: {
      return moveCoins(holdings, patch);
    }

    default: {
      return patch satisfies never;
    }
  }
}

/**
 * The document with the storage edit `patch` made. A refused edit is a caller's bug (the service checks it first with
 * `storageEdit`) and throws.
 */
export function withStorageEdit(document: CharacterDocument, patch: StoragePatch): CharacterDocument {
  const result = storageEdit(document, patch);

  if (result.problem !== undefined) {
    throw new TypeError(`Refused storage edit: ${result.problem}`);
  }

  return { ...document, inventory: result.holdings.inventory, storage: result.holdings.storage };
}
