import { beforeEach, describe, expect, test } from 'bun:test';

import { CharacterName, PlayCommandField } from '@pioneer/character/domain';
import type { Character } from '@pioneer/character/domain';
import { humanAncestryId } from '@pioneer/character/domain/testing';
import { ContentPackBuilder, fixedContent } from '@pioneer/rules/rule-elements/testing';
import { SlotKey } from '@pioneer/rules/sdk';
import { FIRST_VERSION, fixedClock, newId, UserId, ValidationError } from '@pioneer/shared/kernel';
import { rejection } from '@pioneer/shared/kernel/testing';

import { CharacterService } from './character-service';
import { InMemoryCharacterRepository } from './in-memory-character-repository';
import { PlayService } from './play-service';

const clock = fixedClock('2026-12-17T10:00:00Z');
const amiri = UserId.parse(newId());
const pack = new ContentPackBuilder().withId('player-core').withAncestry('human');

describe('PlayService prepared casts', () => {
  let play: PlayService;
  let kyra: Character;

  beforeEach(async () => {
    const repository = new InMemoryCharacterRepository();
    const content = fixedContent(pack.build());
    play = new PlayService(repository, content, clock);
    kyra = await new CharacterService(repository, content, clock).create(amiri, { name: CharacterName.parse('Kyra'), ancestry: humanAncestryId });
  });

  test('refuses a cast from a slot the character has no prepared spell in, with a reason', async () => {
    const refused = await rejection(
      play.patch(amiri, kyra.id, {
        expectedRevision: FIRST_VERSION,
        command: { field: PlayCommandField.CastPrepared, slot: SlotKey.parse('prepared:wizard:1:0') },
      }),
    );

    expect(refused).toBeInstanceOf(ValidationError);
    expect((refused as ValidationError).issues[0]?.message.key).toBe('character.validation.preparedCastNotPrepared');
  });
});
