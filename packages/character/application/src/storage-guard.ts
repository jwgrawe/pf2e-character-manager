import { isStoragePatch, storageEdit, StorageProblem, STORAGE_LOCATIONS_MAX } from '@pioneer/character/domain';
import type { Character, CharacterPatch } from '@pioneer/character/domain';
import { message, ValidationError } from '@pioneer/shared/kernel';

/** The message key each storage refusal is reported with. */
const STORAGE_REFUSALS: Readonly<Record<StorageProblem, string>> = {
  [StorageProblem.NoLocation]: 'character.validation.storage.noLocation',
  [StorageProblem.LocationExists]: 'character.validation.storage.locationExists',
  [StorageProblem.TooManyLocations]: 'character.validation.storage.tooManyLocations',
  [StorageProblem.NotEmpty]: 'character.validation.storage.notEmpty',
  [StorageProblem.NoLine]: 'character.validation.storage.noLine',
  [StorageProblem.SamePlace]: 'character.validation.storage.samePlace',
  [StorageProblem.KeyItem]: 'character.validation.storage.keyItem',
  [StorageProblem.Full]: 'character.validation.storage.full',
  [StorageProblem.ShortCoins]: 'character.validation.storage.shortCoins',
  [StorageProblem.SplitContainer]: 'character.validation.storage.splitContainer',
  [StorageProblem.BadQuantity]: 'character.validation.storage.badQuantity',
  [StorageProblem.IdTaken]: 'character.validation.storage.idTaken',
};

/** Refuses a storage edit that names a location or line the character doesn't have, or would lose or duplicate anything. */
export function assertStorageAllowed(character: Character, patch: CharacterPatch): void {
  if (!isStoragePatch(patch)) {
    return;
  }

  const { problem } = storageEdit(character.document, patch);

  if (problem !== undefined) {
    const refusal =
      problem === StorageProblem.TooManyLocations
        ? message(STORAGE_REFUSALS[problem], { maximum: STORAGE_LOCATIONS_MAX })
        : message(STORAGE_REFUSALS[problem]);

    throw new ValidationError([{ path: ['patch'], message: refusal }]);
  }
}
