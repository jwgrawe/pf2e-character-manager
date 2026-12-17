import { beforeEach, describe, expect, test } from 'bun:test';

import {
  CharacterCommand,
  CoinsSchema,
  InventoryItemId,
  InventoryItemSchema,
  ItemQuantity,
  PlayCommandField,
} from '@pioneer/character/domain';
import type { Character, CharacterPlay, PlayCommand } from '@pioneer/character/domain';
import {
  CharacterBuilder,
  ITEM_FIXTURES,
  ItemFixture,
  itemFixtureId,
  playerCoreClasses,
} from '@pioneer/character/domain/testing';
import { fixedContent } from '@pioneer/rules/rule-elements/testing';
import { FIRST_VERSION, fixedClock, ValidationError } from '@pioneer/shared/kernel';
import type { Version } from '@pioneer/shared/kernel';
import { rejection } from '@pioneer/shared/kernel/testing';

import { InMemoryCharacterRepository } from './in-memory-character-repository';
import { PlayService } from './play-service';

const clock = fixedClock('2026-10-13T10:00:00Z');

/** The id of the nth rope. */
function rope(index: number): InventoryItemId {
  return InventoryItemId.parse(`00000000-0000-4000-8000-${String(index).padStart(12, '0')}`);
}

const FIRST = rope(0);
const SECOND = rope(1);
const THIRD = rope(2);

/** Eleven ropes: one more than anyone can invest. */
const ROPES: Array<InventoryItemId> = Array.from({ length: 11 }, (_unused, index) => rope(index));
const STRANGER = InventoryItemId.parse('99999999-9999-4999-8999-999999999999');

/** A character holding the ropes, the first invested. */
function roper(): Character {
  const items = ROPES.map((id, index) =>
    InventoryItemSchema.parse({
      id,
      item: itemFixtureId(ItemFixture.Rope),
      quantity: ItemQuantity.parse(1),
      invested: index === 0 ? true : undefined,
    }),
  );

  return new CharacterBuilder()
    .named('Ezren')
    .build()
    .withInventory({ items, customItems: [], coins: CoinsSchema.parse({}), ledger: [] }, clock.now());
}

describe('PlayService daily preparations re-investing items', () => {
  let repository: InMemoryCharacterRepository;
  let play: PlayService;
  let ezren: Character;
  let revision: Version;

  async function patch(command: PlayCommand): Promise<CharacterPlay> {
    const saved = await play.patch(ezren.ownerId, ezren.id, { expectedRevision: revision, command });
    ({ revision } = saved);

    return saved;
  }

  async function invested(): Promise<ReadonlyArray<InventoryItemId>> {
    const stored = await repository.findById(ezren.id);

    return (stored?.document.inventory.items ?? []).filter((item) => item.invested === true).map(({ id }) => id);
  }

  beforeEach(async () => {
    const content = fixedContent(playerCoreClasses(), ITEM_FIXTURES);
    repository = new InMemoryCharacterRepository();
    play = new PlayService(repository, content, clock);
    const built = roper();
    ezren = await repository.insert(built, { actor: built.ownerId, command: CharacterCommand.CreateCharacter });
    revision = FIRST_VERSION;
  });

  test('takes the invested items off and puts the chosen ones on, audited as daily preparations', async () => {
    await patch({ field: PlayCommandField.DailyPreparations, invested: [SECOND, THIRD] });

    expect(await invested()).toStrictEqual([SECOND, THIRD]);
    expect(repository.audits.at(-1)?.command).toBe(CharacterCommand.DailyPreparations);
  });

  test('leaves the invested items alone when the command names none', async () => {
    await patch({ field: PlayCommandField.DailyPreparations });

    expect(await invested()).toStrictEqual([FIRST]);
  });

  test.each<{ name: string; invested: Array<InventoryItemId> }>([
    { name: 'more than ten items', invested: ROPES },
    { name: 'an item the character does not hold', invested: [STRANGER] },
  ])('refuses $name, changing nothing', async ({ invested: wanted }) => {
    const error = await rejection(
      play.patch(ezren.ownerId, ezren.id, {
        expectedRevision: revision,
        command: { field: PlayCommandField.DailyPreparations, invested: wanted },
      }),
    );

    expect(error).toBeInstanceOf(ValidationError);
    expect(await invested()).toStrictEqual([FIRST]);
  });
});
