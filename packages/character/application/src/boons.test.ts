import { beforeEach, describe, expect, test } from 'bun:test';

import { BOONS_MAX, Character, CharacterCommand, CharacterName, CharacterPatchField } from '@pioneer/character/domain';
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

const pack = new ContentPackBuilder()
  .withId('player-core')
  .withAncestry('human')
  .withEffect('harvestmans-blessing', 1)
  .withEffect('blessing-of-the-hearth', 1);

const blessing = ContentId.parse(pack.idOf(ContentKind.Effect, 'harvestmans-blessing'));
const hearth = ContentId.parse(pack.idOf(ContentKind.Effect, 'blessing-of-the-hearth'));

function at(expectedVersion: Version, patch: CharacterPatch): PatchCharacterBody {
  return { expectedVersion, patch };
}

describe('CharacterService permanent boons', () => {
  let service: CharacterService;
  let repository: InMemoryCharacterRepository;

  beforeEach(() => {
    repository = new InMemoryCharacterRepository();
    service = new CharacterService(repository, fixedContent(pack.build()), clock);
  });

  test('adds a boon once in order, then removes it, each audited by name', async () => {
    const created = await service.create(amiri, { name: kyra, ancestry: humanAncestryId });
    const add = { field: CharacterPatchField.AddBoon, boon: blessing } as const;
    const { character: first } = await service.patch(amiri, created.id, at(FIRST_VERSION, add));
    const { character: again } = await service.patch(amiri, created.id, at(first.version, add));

    const { character: both } = await service.patch(
      amiri,
      created.id,
      at(again.version, { field: CharacterPatchField.AddBoon, boon: hearth }),
    );

    expect(both.document.build.boons).toStrictEqual([blessing, hearth]);

    const { character: removed } = await service.patch(
      amiri,
      created.id,
      at(both.version, { field: CharacterPatchField.RemoveBoon, boon: blessing }),
    );

    expect(removed.document.build.boons).toStrictEqual([hearth]);
    expect(repository.audits.map((audit) => audit.command)).toStrictEqual([
      CharacterCommand.CreateCharacter,
      CharacterCommand.AddBoon,
      CharacterCommand.AddBoon,
      CharacterCommand.AddBoon,
      CharacterCommand.RemoveBoon,
    ]);
  });

  test('refuses an id no loaded effect has, saving nothing', async () => {
    const created = await service.create(amiri, { name: kyra, ancestry: humanAncestryId });
    const edit = at(FIRST_VERSION, { field: CharacterPatchField.AddBoon, boon: ContentId.parse(humanAncestryId) });
    const error = await rejection(service.patch(amiri, created.id, edit));
    expect(error).toBeInstanceOf(ValidationError);
    // SAFETY: the call under test rejects with a ValidationError for this patch.
    // The rejection() helper returns the thrown value as unknown.
    expect((error as ValidationError).issues).toStrictEqual([
      { path: ['patch', 'boon'], message: { key: 'character.validation.boonUnknown' } },
    ]);
    const unchanged = await service.get(amiri, created.id);
    expect(unchanged.version).toBe(FIRST_VERSION);
  });

  test('refuses a boon past the most a build lists, naming the maximum', async () => {
    const created = await service.create(amiri, { name: kyra, ancestry: humanAncestryId });
    const full = Array.from({ length: BOONS_MAX }, () => ContentId.parse(newId()));

    const listed = new Character({
      document: { ...created.document, build: { ...created.document.build, boons: full } },
      version: created.version,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
    });

    const saved = await repository.update(listed, FIRST_VERSION, {
      actor: amiri,
      command: CharacterCommand.AddBoon,
    });

    const error = await rejection(
      service.patch(amiri, created.id, at(saved.version, { field: CharacterPatchField.AddBoon, boon: blessing })),
    );

    // SAFETY: the call under test rejects with a ValidationError for this patch.
    // The rejection() helper returns the thrown value as unknown.
    expect((error as ValidationError).issues).toStrictEqual([
      { path: ['patch', 'boon'], message: { key: 'character.validation.boonFull', params: { maximum: BOONS_MAX } } },
    ]);
  });
});
