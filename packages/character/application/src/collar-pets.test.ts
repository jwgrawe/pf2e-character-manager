import { beforeEach, describe, expect, test } from 'bun:test';

import {
  CarryState,
  CharacterName,
  CharacterPatchField,
  collarSlot,
  CompanionArchiveReason,
  CompanionId,
  CompanionName,
  InventoryItemId,
  ItemQuantity,
} from '@pioneer/character/domain';
import type { Character, CharacterPatch, Companion } from '@pioneer/character/domain';
import { humanAncestryId } from '@pioneer/character/domain/testing';
import { ContentPackBuilder, fixedContent } from '@pioneer/rules/rule-elements/testing';
import { CompanionKind, ContentKind, SlotKey } from '@pioneer/rules/sdk';
import type { ContentId } from '@pioneer/rules/sdk';
import { fixedClock, newId, UserId, ValidationError, Version } from '@pioneer/shared/kernel';
import { rejection } from '@pioneer/shared/kernel/testing';

import type { CompanionChange } from './character-companion-repository';
import type { CharacterEdit } from './character-repository';
import { CharacterService } from './character-service';
import { InMemoryCharacterCompanionRepository } from './in-memory-character-companion-repository';
import { InMemoryCharacterRepository } from './in-memory-character-repository';

const amiri = UserId.parse(newId());
const one = ItemQuantity.parse(1);
const now = fixedClock('2026-10-07T10:00:00Z').now();

/** Keeps the companion change each save was given, as a real repository writes it in the same transaction. */
class RecordingRepository extends InMemoryCharacterRepository {
  public readonly changes: Array<CompanionChange | undefined> = [];

  public override async update(
    character: Character,
    expectedVersion: Version,
    edit: CharacterEdit,
  ): Promise<Character> {
    this.changes.push(edit.companions);

    return super.update(character, expectedVersion, edit);
  }
}

const pack = new ContentPackBuilder()
  .withId('player-core')
  .withAncestry('human')
  .withMagicItem(ContentKind.Equipment, 'silvanshee-collar', {
    data: { bulk: 1, usage: { type: 'worn', slot: 'necklace' } },
    traits: ['invested'],
  })
  .withMagicItem(ContentKind.Equipment, 'cloak-of-elvenkind', {
    data: { bulk: 1, usage: { type: 'worn', slot: 'cloak' } },
    traits: ['invested'],
  })
  .build();

function contentId(slug: string): ContentId {
  const entry = pack.otherEntries.find((each) => each.slug.endsWith(`:${slug}`));

  if (entry === undefined) {
    throw new TypeError(`No fixture item ${slug}`);
  }

  return entry.id;
}

function last<Item>(items: ReadonlyArray<Item>): Item | undefined {
  const [latest] = items.slice(-1);

  return latest;
}

function familiar(grantedBy: string): Companion {
  return {
    kind: CompanionKind.Familiar,
    id: CompanionId.parse(newId()),
    name: CompanionName.parse('Pip'),
    form: {},
    grantedBy: SlotKey.parse(grantedBy),
    createdAt: now,
    archived: undefined,
  };
}

describe('silvanshee collar pets', () => {
  let service: CharacterService;
  let repository: RecordingRepository;
  let companions: InMemoryCharacterCompanionRepository;
  let character: Character;

  beforeEach(async () => {
    repository = new RecordingRepository();
    companions = new InMemoryCharacterCompanionRepository();
    service = new CharacterService(repository, fixedContent(pack), fixedClock('2026-10-07T10:00:00Z')).withCompanions(
      companions,
    );
    character = await service.create(amiri, { name: CharacterName.parse('Kyra'), ancestry: humanAncestryId });
  });

  async function edit(patch: CharacterPatch): Promise<void> {
    ({ character } = await service.patch(amiri, character.id, { expectedVersion: character.version, patch }));
  }

  async function give(slug: string): Promise<InventoryItemId> {
    await edit({ field: CharacterPatchField.GiftItem, item: contentId(slug), quantity: one, container: undefined });
    const line = last(character.document.inventory.items)?.id ?? InventoryItemId.parse(newId());
    await edit({ field: CharacterPatchField.CarryItem, id: line, carry: { state: CarryState.Worn } });

    return line;
  }

  async function wear(slug: string): Promise<InventoryItemId> {
    const line = await give(slug);
    await edit({ field: CharacterPatchField.InvestItem, id: line, invested: true });

    return line;
  }

  async function keep(pet: Companion): Promise<void> {
    await companions.add({ actor: amiri, characterId: character.id, expectedVersion: Version.parse(1), at: now }, pet);
  }

  test('investing a collar grants a familiar under its line', async () => {
    const line = await wear('silvanshee-collar');
    const change = last(repository.changes);

    expect(change?.add).toMatchObject([{ kind: CompanionKind.Familiar, grantedBy: collarSlot(line) }]);
    expect(change?.archive).toStrictEqual([]);
  });

  test('another item, invested, grants no pet', async () => {
    await wear('cloak-of-elvenkind');

    expect(repository.changes.every((change) => change === undefined)).toBe(true);
  });

  test('taking the collar off, or losing it, archives its pet as released', async () => {
    const line = await wear('silvanshee-collar');
    const pet = familiar(collarSlot(line));
    await keep(pet);

    await edit({ field: CharacterPatchField.InvestItem, id: line, invested: false });
    await edit({ field: CharacterPatchField.RemoveItem, id: line });

    const released = { id: pet.id, reason: CompanionArchiveReason.Released };

    const [latest] = repository.changes.slice(-1);
    const [previous] = repository.changes.slice(-2);

    expect(previous).toMatchObject({ add: [], archive: [released] });
    expect(latest).toBeUndefined();
  });

  test('a character with a familiar of its own cannot wear the collar', async () => {
    await keep(familiar('familiar:1'));
    const line = await give('silvanshee-collar');

    const error = await rejection(
      service.patch(amiri, character.id, {
        expectedVersion: character.version,
        patch: { field: CharacterPatchField.InvestItem, id: line, invested: true },
      }),
    );

    expect(error).toBeInstanceOf(ValidationError);
    expect(error).toMatchObject({
      issues: [{ path: ['patch', 'id'], message: { key: 'character.validation.collarFamiliarTaken' } }],
    });
  });
});
