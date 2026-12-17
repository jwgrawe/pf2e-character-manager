import { beforeEach, describe, expect, test } from 'bun:test';

import { CharacterName, CharacterPatchField } from '@pioneer/character/domain';
import type { Character } from '@pioneer/character/domain';
import { humanAncestryId } from '@pioneer/character/domain/testing';
import { ContentPackBuilder, fixedContent } from '@pioneer/rules/rule-elements/testing';
import { ContentId, Slug } from '@pioneer/rules/sdk';
import { FIRST_VERSION, fixedClock, newId, UserId, ValidationError } from '@pioneer/shared/kernel';
import { rejection } from '@pioneer/shared/kernel/testing';

import { CharacterService } from './character-service';
import { InMemoryCharacterRepository } from './in-memory-character-repository';

const clock = fixedClock('2026-12-17T10:00:00Z');
const amiri = UserId.parse(newId());
const pack = new ContentPackBuilder().withId('player-core').withAncestry('human');

describe('CharacterService spellbooks', () => {
  let service: CharacterService;
  let kyra: Character;

  beforeEach(async () => {
    const repository = new InMemoryCharacterRepository();
    service = new CharacterService(repository, fixedContent(pack.build()), clock);
    kyra = await service.create(amiri, { name: CharacterName.parse('Kyra'), ancestry: humanAncestryId });
  });

  async function refusalOf(patch: Parameters<CharacterService['patch']>[2]['patch']): Promise<string | undefined> {
    const refused = await rejection(service.patch(amiri, kyra.id, { expectedVersion: FIRST_VERSION, patch }));

    expect(refused).toBeInstanceOf(ValidationError);

    return (refused as ValidationError).issues[0]?.message.key;
  }

  test('refuses a book for an entry the character does not prepare from, with a reason', async () => {
    expect(
      await refusalOf({
        field: CharacterPatchField.LearnSpell,
        entry: Slug.parse('wizard'),
        spell: ContentId.parse(newId()),
      }),
    ).toBe('character.validation.spellbook.notPreparedEntry');
  });

  test('refuses stopping a book the character does not keep', async () => {
    expect(await refusalOf({ field: CharacterPatchField.StopSpellbook, entry: Slug.parse('wizard') })).toBe(
      'character.validation.spellbook.noBook',
    );
  });
});
