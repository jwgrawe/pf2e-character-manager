import { beforeEach, describe, expect, test } from 'bun:test';

import {
  Character,
  CharacterCommand,
  CharacterName,
  CharacterPatchField,
  RITUALS_MAX,
} from '@pioneer/character/domain';
import type { CharacterPatch, PatchCharacterBody } from '@pioneer/character/domain';
import { humanAncestryId } from '@pioneer/character/domain/testing';
import { ContentPackBuilder, fixedContent } from '@pioneer/rules/rule-elements/testing';
import { ContentId, ContentKind } from '@pioneer/rules/sdk';
import { FIRST_VERSION, fixedClock, newId, UserId, ValidationError } from '@pioneer/shared/kernel';
import type { Version } from '@pioneer/shared/kernel';
import { rejection } from '@pioneer/shared/kernel/testing';

import { CharacterService } from './character-service';
import { InMemoryCharacterRepository } from './in-memory-character-repository';

const kyra = CharacterName.parse('Kyra');
const amiri = UserId.parse(newId());
const clock = fixedClock('2026-10-12T10:00:00Z');

const RITUAL = {
  rank: 3,
  time: { type: 'time', count: 1, unit: 'day' },
  primary: { text: 'Religion (trained)' },
  secondary: { checks: [] },
} as const;

const pack = new ContentPackBuilder()
  .withId('player-core')
  .withAncestry('human')
  .withItem(ContentKind.Ritual, 'consecrate', RITUAL)
  .withItem(ContentKind.Ritual, 'planar-ally', RITUAL);

const consecrate = ContentId.parse(pack.idOf(ContentKind.Ritual, 'consecrate'));
const ally = ContentId.parse(pack.idOf(ContentKind.Ritual, 'planar-ally'));

function at(expectedVersion: Version, patch: CharacterPatch): PatchCharacterBody {
  return { expectedVersion, patch };
}

describe('CharacterService known rituals', () => {
  let service: CharacterService;
  let repository: InMemoryCharacterRepository;

  beforeEach(() => {
    repository = new InMemoryCharacterRepository();
    service = new CharacterService(repository, fixedContent(pack.build()), clock);
  });

  test('learns a ritual once in order, then forgets it, each audited by name', async () => {
    const created = await service.create(amiri, { name: kyra, ancestry: humanAncestryId });
    const learn = { field: CharacterPatchField.AddRitual, ritual: consecrate } as const;
    const { character: first } = await service.patch(amiri, created.id, at(FIRST_VERSION, learn));
    const { character: again } = await service.patch(amiri, created.id, at(first.version, learn));

    const { character: both } = await service.patch(
      amiri,
      created.id,
      at(again.version, { field: CharacterPatchField.AddRitual, ritual: ally }),
    );

    expect(both.document.build.rituals).toStrictEqual([consecrate, ally]);

    const { character: forgot } = await service.patch(
      amiri,
      created.id,
      at(both.version, { field: CharacterPatchField.RemoveRitual, ritual: consecrate }),
    );

    expect(forgot.document.build.rituals).toStrictEqual([ally]);
    expect(repository.audits.map((audit) => audit.command)).toStrictEqual([
      CharacterCommand.CreateCharacter,
      CharacterCommand.AddRitual,
      CharacterCommand.AddRitual,
      CharacterCommand.AddRitual,
      CharacterCommand.RemoveRitual,
    ]);
  });

  test('refuses an id no loaded ritual has, saving nothing', async () => {
    const created = await service.create(amiri, { name: kyra, ancestry: humanAncestryId });
    const edit = at(FIRST_VERSION, { field: CharacterPatchField.AddRitual, ritual: ContentId.parse(humanAncestryId) });
    const error = await rejection(service.patch(amiri, created.id, edit));
    expect(error).toBeInstanceOf(ValidationError);
    // SAFETY: the call under test rejects with a ValidationError for this patch.
    // The rejection() helper returns the thrown value as unknown.
    expect((error as ValidationError).issues).toStrictEqual([
      { path: ['patch', 'ritual'], message: { key: 'character.validation.ritualUnknown' } },
    ]);
    const unchanged = await service.get(amiri, created.id);
    expect(unchanged.version).toBe(FIRST_VERSION);
  });

  test('refuses a ritual past the most a build lists, naming the maximum', async () => {
    const created = await service.create(amiri, { name: kyra, ancestry: humanAncestryId });
    const full = Array.from({ length: RITUALS_MAX }, () => ContentId.parse(newId()));

    const listed = new Character({
      document: { ...created.document, build: { ...created.document.build, rituals: full } },
      version: created.version,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
    });

    const saved = await repository.update(listed, FIRST_VERSION, {
      actor: amiri,
      command: CharacterCommand.AddRitual,
    });

    const error = await rejection(
      service.patch(amiri, created.id, at(saved.version, { field: CharacterPatchField.AddRitual, ritual: consecrate })),
    );

    // SAFETY: the call under test rejects with a ValidationError for this patch.
    // The rejection() helper returns the thrown value as unknown.
    expect((error as ValidationError).issues).toStrictEqual([
      {
        path: ['patch', 'ritual'],
        message: { key: 'character.validation.ritualFull', params: { maximum: RITUALS_MAX } },
      },
    ]);
  });
});
