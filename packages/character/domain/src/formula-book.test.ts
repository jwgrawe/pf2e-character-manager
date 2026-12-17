import { describe, expect, test } from 'bun:test';

import { ContentId, ContentLevel, CopperValue } from '@pioneer/rules/sdk';
import { installRulesFakes } from '@pioneer/rules/sdk/testing';
import { fixedClock } from '@pioneer/shared/kernel';

import { Character } from './character';
import { CharacterPatchField } from './character-patch';
import { LedgerReason } from './coin-ledger';
import { formulaFor } from './formula-book';
import { FormulaSource } from './formula-book-fields';
import { formulaPrice } from './formula-price';
import { InventorySchema } from './inventory';
import { CharacterBuilder, humanAncestryId } from './testing';

installRulesFakes();

const LATER = fixedClock('2026-10-07T10:00:00Z').now();
const TORCH = ContentId.parse('6f0a1b2c-0000-4000-8000-000000000001');
const CROSSBOW = ContentId.parse('6f0a1b2c-0000-4000-8000-000000000002');
const FEAT = ContentId.parse('6f0a1b2c-0000-4000-8000-000000000003');

/** A character created holding `gold` gold pieces. */
function withCoins(gold: number): Character {
  const base = new CharacterBuilder().build();

  return Character.create({
    id: base.id,
    ownerId: base.ownerId,
    name: base.name,
    ancestry: humanAncestryId,
    inventory: InventorySchema.parse({ coins: { gp: gold } }),
    now: LATER,
  });
}

describe('the formula book', () => {
  test('starts empty', () => {
    expect(withCoins(0).document.build.formulas).toEqual([]);
  });

  test('adds a formula by hand', () => {
    const next = withCoins(0).apply({ field: CharacterPatchField.AddFormula, item: TORCH }, LATER);

    expect(formulaFor(next.document, TORCH)).toEqual({ item: TORCH, source: FormulaSource.Manual, archived: false });
  });

  test('adds a formula from a feat, naming the feat', () => {
    const next = withCoins(0).apply({ field: CharacterPatchField.AddFormula, item: TORCH, feat: FEAT }, LATER);

    expect(formulaFor(next.document, TORCH)).toEqual({
      item: TORCH,
      source: FormulaSource.Feat,
      feat: FEAT,
      archived: false,
    });
  });

  test('lists a formula once', () => {
    const once = withCoins(0).apply({ field: CharacterPatchField.AddFormula, item: TORCH }, LATER);

    expect(() => once.apply({ field: CharacterPatchField.AddFormula, item: TORCH }, LATER)).toThrow(TypeError);
  });

  test('pays for a bought formula through the coin ledger', () => {
    const cost = CopperValue.parse(200);
    const next = withCoins(3).apply({ field: CharacterPatchField.BuyFormula, item: CROSSBOW }, LATER, { cost });
    const last = next.document.inventory.ledger.at(-1);

    expect(formulaFor(next.document, CROSSBOW)?.source).toBe(FormulaSource.Purchase);
    expect(next.document.inventory.coins).toMatchObject({ gp: 1 });
    expect(last?.reason).toBe(LedgerReason.Purchase);
  });

  test('refuses a purchase with no cost or coins that fall short', () => {
    const buy = { field: CharacterPatchField.BuyFormula, item: CROSSBOW } as const;

    expect(() => withCoins(3).apply(buy, LATER)).toThrow(TypeError);
    expect(() => withCoins(1).apply(buy, LATER, { cost: CopperValue.parse(200) })).toThrow(TypeError);
  });

  test('archives a formula and restores it, never deleting it', () => {
    const added = withCoins(0).apply({ field: CharacterPatchField.AddFormula, item: TORCH }, LATER);
    const archived = added.apply({ field: CharacterPatchField.ArchiveFormula, item: TORCH }, LATER);

    expect(formulaFor(archived.document, TORCH)?.archived).toBe(true);

    const restored = archived.apply({ field: CharacterPatchField.RestoreFormula, item: TORCH }, LATER);

    expect(formulaFor(restored.document, TORCH)?.archived).toBe(false);
  });

  test('refuses to archive a formula the book lacks', () => {
    expect(() => withCoins(0).apply({ field: CharacterPatchField.ArchiveFormula, item: TORCH }, LATER)).toThrow(
      TypeError,
    );
  });
});

describe('formulaPrice', () => {
  test('follows the price table by item level', () => {
    expect(formulaPrice(ContentLevel.parse(0))).toBe(CopperValue.parse(50));
    expect(formulaPrice(ContentLevel.parse(1))).toBe(CopperValue.parse(100));
    expect(formulaPrice(ContentLevel.parse(20))).toBe(CopperValue.parse(350_000));
  });

  test('has no price past level 20', () => {
    expect(formulaPrice(ContentLevel.parse(21))).toBeUndefined();
  });

  test("starts the book with the items named, skipping the ones it holds, each from the basic crafter's book", () => {
    const held = withCoins(0).apply({ field: CharacterPatchField.AddFormula, item: TORCH }, LATER);
    const next = held.apply({ field: CharacterPatchField.StartFormulas, items: [TORCH, CROSSBOW, CROSSBOW] }, LATER);

    expect(next.document.build.formulas).toEqual([
      { item: TORCH, source: FormulaSource.Manual, archived: false },
      { item: CROSSBOW, source: FormulaSource.Book, archived: false },
    ]);
  });
});
