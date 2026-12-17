import { beforeEach, describe, expect, test } from 'bun:test';

import {
  CharacterCommand,
  CharacterName,
  CharacterPatchField,
  CoinsSchema,
  formulaFor,
  LedgerReason,
} from '@pioneer/character/domain';
import type { Character, CharacterPatch } from '@pioneer/character/domain';
import { humanAncestryId, ITEM_FIXTURES, ItemFixture, itemFixtureId } from '@pioneer/character/domain/testing';
import { ContentPackBuilder, fixedContent } from '@pioneer/rules/rule-elements/testing';
import { ContentId } from '@pioneer/rules/sdk';
import { fixedClock, newId, UserId, ValidationError } from '@pioneer/shared/kernel';
import { rejection } from '@pioneer/shared/kernel/testing';

import { CharacterService } from './character-service';
import { InMemoryCharacterRepository } from './in-memory-character-repository';

const amiri = UserId.parse(newId());
const SWORD = itemFixtureId(ItemFixture.Longsword);

describe('CharacterService formula book', () => {
  let service: CharacterService;
  let repository: InMemoryCharacterRepository;
  let character: Character;

  beforeEach(async () => {
    const core = new ContentPackBuilder().withId('player-core').withAncestry('human').build();
    repository = new InMemoryCharacterRepository();
    service = new CharacterService(repository, fixedContent(core, ITEM_FIXTURES), fixedClock('2026-10-07T10:00:00Z'));
    character = await service.create(amiri, { name: CharacterName.parse('Kyra'), ancestry: humanAncestryId });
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

  test('adds a formula by hand, audited as addFormula', async () => {
    await edit({ field: CharacterPatchField.AddFormula, item: SWORD });

    expect(formulaFor(character.document, SWORD)?.archived).toBe(false);
    expect(repository.audits.at(-1)?.command).toBe(CharacterCommand.AddFormula);
  });

  test('buys a formula at the price for its level, through the coin ledger', async () => {
    await edit({ field: CharacterPatchField.SetCoins, coins: CoinsSchema.parse({ gp: 2 }) });
    await edit({ field: CharacterPatchField.BuyFormula, item: SWORD });

    expect(formulaFor(character.document, SWORD)?.source).toBe('purchase');
    expect(character.document.inventory.coins).toStrictEqual(CoinsSchema.parse({ gp: 1, sp: 5 }));
    expect(character.document.inventory.ledger.at(-1)?.reason).toBe(LedgerReason.Purchase);
    expect(repository.audits.at(-1)?.command).toBe(CharacterCommand.BuyFormula);
  });

  test('refuses a purchase the coins do not cover, and changes nothing', async () => {
    const patch = { field: CharacterPatchField.BuyFormula, item: SWORD } as const;

    expect(await refusal(patch)).toEqual(['character.validation.cannotAffordFormula']);
    expect(character.document.build.formulas).toEqual([]);
  });

  test('refuses an item no loaded pack has', async () => {
    const patch = { field: CharacterPatchField.AddFormula, item: ContentId.parse(newId()) } as const;

    expect(await refusal(patch)).toEqual(['character.validation.formulaUnknownItem']);
  });

  test('refuses a formula the book has already', async () => {
    await edit({ field: CharacterPatchField.AddFormula, item: SWORD });

    expect(await refusal({ field: CharacterPatchField.AddFormula, item: SWORD })).toEqual([
      'character.validation.formulaKnown',
    ]);
  });

  test('archives a formula and restores it, and refuses either twice', async () => {
    await edit({ field: CharacterPatchField.AddFormula, item: SWORD });
    await edit({ field: CharacterPatchField.ArchiveFormula, item: SWORD });

    expect(formulaFor(character.document, SWORD)?.archived).toBe(true);
    expect(await refusal({ field: CharacterPatchField.ArchiveFormula, item: SWORD })).toEqual([
      'character.validation.formulaNotListed',
    ]);

    await edit({ field: CharacterPatchField.RestoreFormula, item: SWORD });

    expect(formulaFor(character.document, SWORD)?.archived).toBe(false);
    expect(await refusal({ field: CharacterPatchField.RestoreFormula, item: SWORD })).toEqual([
      'character.validation.formulaNotArchived',
    ]);
  });

  test('refuses a formula from a feat no loaded pack has', async () => {
    const feat = ContentId.parse(newId());

    expect(await refusal({ field: CharacterPatchField.AddFormula, item: SWORD, feat })).toEqual([
      'character.validation.formulaFeatNoGrant',
    ]);
  });

  test("refuses the basic crafter's book to a character untrained in Crafting, and changes nothing", async () => {
    const items = [itemFixtureId(ItemFixture.Rope)];

    expect(await refusal({ field: CharacterPatchField.StartFormulas, items })).toEqual([
      'character.validation.formulaStartUntrained',
    ]);
    expect(character.document.build.formulas).toEqual([]);
  });
});
