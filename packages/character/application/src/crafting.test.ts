import { beforeEach, describe, expect, test } from 'bun:test';

import {
  CharacterCommand,
  CharacterLevel,
  CharacterName,
  CharacterPatchField,
  CoinsSchema,
  coinsValue,
  CraftDays,
  CRAFTING_SETUP_DAYS,
  ItemQuantity,
  LedgerReason,
} from '@pioneer/character/domain';
import type { Character, CharacterPatch } from '@pioneer/character/domain';
import { humanAncestryId, ITEM_FIXTURES, ItemFixture, itemFixtureId } from '@pioneer/character/domain/testing';
import { ContentPackBuilder, fixedContent } from '@pioneer/rules/rule-elements/testing';
import { DegreeOfSuccess, Proficiency } from '@pioneer/rules/sdk';
import { fixedClock, newId, UserId, ValidationError } from '@pioneer/shared/kernel';
import { rejection } from '@pioneer/shared/kernel/testing';

import { CharacterService } from './character-service';
import { InMemoryCharacterRepository } from './in-memory-character-repository';

const amiri = UserId.parse(newId());
const SWORD = itemFixtureId(ItemFixture.Longsword);
const SETUP = CraftDays.parse(CRAFTING_SETUP_DAYS);

const START = { field: CharacterPatchField.StartCrafting, item: SWORD, rank: Proficiency.Trained } as const;

const FINISH = {
  field: CharacterPatchField.FinishCrafting,
  rank: Proficiency.Trained,
  degree: DegreeOfSuccess.Success,
} as const;

describe('CharacterService crafting', () => {
  let service: CharacterService;
  let repository: InMemoryCharacterRepository;
  let character: Character;

  beforeEach(async () => {
    const core = new ContentPackBuilder().withId('player-core').withAncestry('human').build();
    repository = new InMemoryCharacterRepository();
    service = new CharacterService(repository, fixedContent(core, ITEM_FIXTURES), fixedClock('2026-10-07T10:00:00Z'));
    character = await service.create(amiri, { name: CharacterName.parse('Kyra'), ancestry: humanAncestryId });
    await edit({ field: CharacterPatchField.SetCoins, coins: CoinsSchema.parse({ gp: 10 }) });
  });

  /** Applies `patch` to the character at its current version and keeps the result. */
  async function edit(patch: CharacterPatch): Promise<Character> {
    ({ character } = await service.patch(amiri, character.id, { expectedVersion: character.version, patch }));

    return character;
  }

  /** The message keys the service refuses `patch` with. */
  async function refusal(patch: CharacterPatch): Promise<ReadonlyArray<string>> {
    const error = await rejection(service.patch(amiri, character.id, { expectedVersion: character.version, patch }));

    if (!(error instanceof ValidationError)) {
      throw new TypeError('expected the patch to be refused with a ValidationError');
    }

    return error.issues.map((issue) => issue.message.key);
  }

  test('refuses a start with no formula for the item', async () => {
    expect(await refusal(START)).toEqual(['character.validation.craftingNoFormula']);
  });

  test('starts, works and finishes a project, paying through the ledger', async () => {
    await edit({ field: CharacterPatchField.AddFormula, item: SWORD });
    await edit(START);

    expect(character.document.inventory.coins).toStrictEqual(CoinsSchema.parse({ gp: 9, sp: 5 }));
    expect(character.document.inventory.ledger.at(-1)?.reason).toBe(LedgerReason.Crafting);
    expect(repository.audits.at(-1)?.command).toBe(CharacterCommand.StartCrafting);

    expect(await refusal(FINISH)).toEqual(['character.validation.craftingNotSetUp']);

    await edit({ field: CharacterPatchField.WorkCrafting, days: SETUP });
    await edit(FINISH);

    expect(character.document.build.crafting).toBeUndefined();
    expect(character.document.inventory.items.map(({ item }) => item)).toContain(SWORD);
    expect(character.document.inventory.coins).toStrictEqual(CoinsSchema.parse({ gp: 9 }));
    expect(repository.audits.at(-1)?.command).toBe(CharacterCommand.FinishCrafting);
  });

  test('refuses an item whose level needs a higher rank than the one reported', async () => {
    const masterwork = itemFixtureId(ItemFixture.MasterworkSword);

    await edit({ field: CharacterPatchField.Level, value: CharacterLevel.parse(9) });
    await edit({ field: CharacterPatchField.AddFormula, item: masterwork });

    expect(
      await refusal({ field: CharacterPatchField.StartCrafting, item: masterwork, rank: Proficiency.Expert }),
    ).toEqual(['character.validation.craftingRankTooLow']);

    await edit({ field: CharacterPatchField.StartCrafting, item: masterwork, rank: Proficiency.Master });

    expect(character.document.build.crafting?.item).toBe(masterwork);
  });

  test('crafts a batch of an item sold in batches as one inventory line, its price and materials those of the batch', async () => {
    const arrows = itemFixtureId(ItemFixture.Arrows);

    const batch = {
      field: CharacterPatchField.StartCrafting,
      item: arrows,
      rank: Proficiency.Trained,
      quantity: ItemQuantity.parse(20),
    } as const;

    await edit({ field: CharacterPatchField.AddFormula, item: arrows });
    await edit(batch);

    expect(character.document.build.crafting).toMatchObject({ quantity: 20, price: 20, materials: 10 });
    expect(character.document.inventory.coins).toStrictEqual(CoinsSchema.parse({ gp: 9, sp: 9, cp: 0 }));

    await edit({ field: CharacterPatchField.WorkCrafting, days: SETUP });
    await edit(FINISH);

    expect(character.document.inventory.items.filter(({ item }) => item === arrows)).toMatchObject([{ quantity: 20 }]);
  });

  test('makes one batch when none is asked for, and refuses a part of one and more than one of an item sold singly', async () => {
    const arrows = itemFixtureId(ItemFixture.Arrows);

    await edit({ field: CharacterPatchField.AddFormula, item: arrows });
    await edit({ field: CharacterPatchField.AddFormula, item: SWORD });

    expect(await refusal({ ...START, item: arrows, quantity: ItemQuantity.parse(15) })).toEqual([
      'character.validation.craftingBatchSize',
    ]);
    expect(await refusal({ ...START, quantity: ItemQuantity.parse(2) })).toEqual([
      'character.validation.craftingNotBatch',
    ]);

    await edit({ field: CharacterPatchField.StartCrafting, item: arrows, rank: Proficiency.Trained });

    expect(character.document.build.crafting?.quantity).toBe(ItemQuantity.parse(10));
  });

  test('refuses a second project and work with none', async () => {
    expect(await refusal({ field: CharacterPatchField.WorkCrafting, days: SETUP })).toEqual([
      'character.validation.craftingNone',
    ]);

    await edit({ field: CharacterPatchField.AddFormula, item: SWORD });
    await edit(START);

    expect(await refusal(START)).toEqual(['character.validation.craftingBusy']);
  });

  test('refuses materials the coins do not cover', async () => {
    await edit({ field: CharacterPatchField.AddFormula, item: SWORD });
    await edit({ field: CharacterPatchField.SetCoins, coins: CoinsSchema.parse({}) });

    expect(await refusal(START)).toEqual(['character.validation.cannotAffordCrafting']);
  });

  test('refuses a finish the coins do not cover, and keeps the project', async () => {
    await edit({ field: CharacterPatchField.AddFormula, item: SWORD });
    await edit(START);
    await edit({ field: CharacterPatchField.WorkCrafting, days: SETUP });
    await edit({ field: CharacterPatchField.SetCoins, coins: CoinsSchema.parse({}) });

    expect(await refusal(FINISH)).toEqual(['character.validation.cannotAffordCrafting']);
    expect(character.document.build.crafting).toBeDefined();
  });

  test('gives the project up with the materials back', async () => {
    await edit({ field: CharacterPatchField.AddFormula, item: SWORD });
    await edit(START);
    await edit({ field: CharacterPatchField.CancelCrafting });

    expect(character.document.build.crafting).toBeUndefined();
    expect(coinsValue(character.document.inventory.coins)).toBe(coinsValue(CoinsSchema.parse({ gp: 10 })));
  });
});
