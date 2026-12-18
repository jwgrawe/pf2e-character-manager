import { beforeEach, describe, expect, test } from 'bun:test';

import { CharacterName, CharacterPatchField, pickOverrideOf } from '@pioneer/character/domain';
import type { Character } from '@pioneer/character/domain';
import { humanAncestryId } from '@pioneer/character/domain/testing';
import { ContentPackBuilder, fixedContent } from '@pioneer/rules/rule-elements/testing';
import { ContentId, SlotKey } from '@pioneer/rules/sdk';
import { FIRST_VERSION, fixedClock, newId, UserId, ValidationError } from '@pioneer/shared/kernel';
import { rejection } from '@pioneer/shared/kernel/testing';

import { CharacterService } from './character-service';
import { InMemoryCharacterRepository } from './in-memory-character-repository';
import { OVERRIDE_NO_SLOT } from './slot-edit-guard';

const clock = fixedClock('2026-12-18T10:00:00Z');
const amiri = UserId.parse(newId());
const pack = new ContentPackBuilder().withId('player-core').withAncestry('human');
const HERITAGE = SlotKey.parse('heritage');

describe('CharacterService pick overrides (ADR 0018)', () => {
  let service: CharacterService;
  let kyra: Character;

  beforeEach(async () => {
    const repository = new InMemoryCharacterRepository();
    service = new CharacterService(repository, fixedContent(pack.build()), clock);
    kyra = await service.create(amiri, { name: CharacterName.parse('Kyra'), ancestry: humanAncestryId });
  });

  test('stores a pick the slot does not offer, flagged, with its note', async () => {
    const heritage = ContentId.parse(newId());
    const { character } = await service.patch(amiri, kyra.id, {
      expectedVersion: FIRST_VERSION,
      patch: { field: CharacterPatchField.OverrideSlot, slot: HERITAGE, selection: heritage, note: '  GM ruling  ' },
    });

    expect(character.document.build.choices[HERITAGE]).toBe(heritage);
    expect(pickOverrideOf(character.document, HERITAGE)).toStrictEqual({ selection: heritage, note: 'GM ruling' });
  });

  test('an ordinary edit of the slot drops the override', async () => {
    const heritage = ContentId.parse(newId());
    const overridden = await service.patch(amiri, kyra.id, {
      expectedVersion: FIRST_VERSION,
      patch: { field: CharacterPatchField.OverrideSlot, slot: HERITAGE, selection: heritage },
    });
    const { character } = await service.patch(amiri, kyra.id, {
      expectedVersion: overridden.character.version,
      patch: { field: CharacterPatchField.ClearSlot, slot: HERITAGE },
    });

    expect(character.document.build.choices[HERITAGE]).toBeUndefined();
    expect(character.document.build.pickOverrides).toStrictEqual({});
  });

  test('refuses an override for a slot the character never has', async () => {
    const refused = await rejection(
      service.patch(amiri, kyra.id, {
        expectedVersion: FIRST_VERSION,
        patch: { field: CharacterPatchField.OverrideSlot, slot: SlotKey.parse('class-feat-99'), selection: ContentId.parse(newId()) },
      }),
    );

    expect(refused).toBeInstanceOf(ValidationError);
    expect((refused as ValidationError).issues[0]?.message.key).toBe(OVERRIDE_NO_SLOT);
  });
});
