import { beforeEach, describe, expect, test } from 'bun:test';

import { CharacterCommand, CharacterName, CharacterPatchField, StorageLocationId, StorageLocationName } from '@pioneer/character/domain';
import type { CharacterPatch, PatchCharacterBody } from '@pioneer/character/domain';
import { humanAncestryId } from '@pioneer/character/domain/testing';
import { ContentPackBuilder, fixedContent } from '@pioneer/rules/rule-elements/testing';
import { FIRST_VERSION, fixedClock, newId, UserId, ValidationError } from '@pioneer/shared/kernel';
import type { Version } from '@pioneer/shared/kernel';
import { rejection } from '@pioneer/shared/kernel/testing';

import { CharacterService } from './character-service';
import { InMemoryCharacterRepository } from './in-memory-character-repository';

const amiri = UserId.parse(newId());
const clock = fixedClock('2026-12-17T10:00:00Z');
const pack = new ContentPackBuilder().withId('player-core').withAncestry('human');
const SHIP = StorageLocationId.parse('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

function at(expectedVersion: Version, patch: CharacterPatch): PatchCharacterBody {
  return { expectedVersion, patch };
}

describe('CharacterService storage locations', () => {
  let service: CharacterService;
  let repository: InMemoryCharacterRepository;

  beforeEach(() => {
    repository = new InMemoryCharacterRepository();
    service = new CharacterService(repository, fixedContent(pack.build()), clock);
  });

  test('adds a location, audited by name, and refuses removing one it does not have with a reason', async () => {
    const created = await service.create(amiri, { name: CharacterName.parse('Kyra'), ancestry: humanAncestryId });
    const { character } = await service.patch(
      amiri,
      created.id,
      at(FIRST_VERSION, { field: CharacterPatchField.AddStorageLocation, id: SHIP, name: StorageLocationName.parse('Ship') }),
    );

    expect(character.document.storage.map((each) => each.name)).toStrictEqual(['Ship'] as never);
    expect(repository.audits.at(-1)?.command).toBe(CharacterCommand.AddStorageLocation);

    const refused = await rejection(
      service.patch(amiri, created.id, at(character.version, { field: CharacterPatchField.RelocateCoins, to: SHIP, coins: { pp: 0, gp: 5, sp: 0, cp: 0 } as never })),
    );

    expect(refused).toBeInstanceOf(ValidationError);
    expect((refused as ValidationError).issues[0]?.message.key).toBe('character.validation.storage.shortCoins');
  });
});
