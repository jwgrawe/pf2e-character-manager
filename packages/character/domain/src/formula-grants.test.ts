import { describe, expect, test } from 'bun:test';

import { ContentId, ContentLevel, EntrySlug, Rarity, Trait } from '@pioneer/rules/sdk';
import { installRulesFakes } from '@pioneer/rules/sdk/testing';
import { fixedClock } from '@pioneer/shared/kernel';

import type { CharacterDocument } from './character-document';
import { CharacterPatchField } from './character-patch';
import {
  CORE_FORMULA_GRANTS,
  featFormulasFull,
  FormulaGrantRefusal,
  formulaGrantRefusal,
  formulasFromFeat,
  isLapsed,
  isStartingFormula,
} from './formula-grants';
import type { GrantedItem } from './formula-grants';
import { CharacterBuilder } from './testing';

installRulesFakes();

const NOW = fixedClock('2026-10-07T10:00:00Z').now();
const FEAT = ContentId.parse('6f0a1b2c-0000-4000-8000-000000000003');
const ALCHEMICAL = EntrySlug.parse('feat:alchemical-crafting');
const MAGICAL = EntrySlug.parse('feat:magical-crafting');
const TOUGHNESS = EntrySlug.parse('feat:toughness');
const HELD = new Set<string>([ALCHEMICAL]);

function item(level: number, traits: ReadonlyArray<string>, rarity: Rarity = Rarity.Common): GrantedItem {
  return { level: ContentLevel.parse(level), rarity, traits: traits.map((trait) => Trait.parse(trait)) };
}

/** A character whose book has `count` formulas from `FEAT`. */
function withFormulasFromFeat(count: number): CharacterDocument {
  let character = new CharacterBuilder().build();

  for (let index = 0; index < count; index += 1) {
    const id = ContentId.parse(`6f0a1b2c-0000-4000-8000-00000000010${index}`);
    character = character.apply({ field: CharacterPatchField.AddFormula, item: id, feat: FEAT }, NOW);
  }

  return character.document;
}

describe('formula grants', () => {
  test.each([
    {
      name: 'a common alchemical item of 1st level',
      slug: ALCHEMICAL,
      granted: item(1, ['alchemical']),
      already: 0,
      expected: undefined,
    },
    {
      name: "an item above the feat's level",
      slug: ALCHEMICAL,
      granted: item(2, ['alchemical']),
      already: 0,
      expected: FormulaGrantRefusal.WrongItem,
    },
    {
      name: "an item without the feat's trait",
      slug: ALCHEMICAL,
      granted: item(1, ['magical']),
      already: 0,
      expected: FormulaGrantRefusal.WrongItem,
    },
    {
      name: 'an uncommon item',
      slug: ALCHEMICAL,
      granted: item(1, ['alchemical'], Rarity.Uncommon),
      already: 0,
      expected: FormulaGrantRefusal.WrongItem,
    },
    {
      name: 'a fifth formula past the four the feat gives',
      slug: ALCHEMICAL,
      granted: item(1, ['alchemical']),
      already: 4,
      expected: FormulaGrantRefusal.Full,
    },
    {
      name: 'a feat the character lacks',
      slug: MAGICAL,
      granted: item(2, ['magical']),
      already: 0,
      expected: FormulaGrantRefusal.NotTaken,
    },
  ])('refuses $name', ({ slug, granted, already, expected }) => {
    const refusal = formulaGrantRefusal(CORE_FORMULA_GRANTS, {
      document: withFormulasFromFeat(already),
      feat: FEAT,
      slug,
      item: granted,
      held: HELD,
    });

    expect(refusal).toBe(expected);
  });

  test('a feat with no grant adds no formulas', () => {
    const refusal = formulaGrantRefusal(CORE_FORMULA_GRANTS, {
      document: withFormulasFromFeat(0),
      feat: FEAT,
      slug: EntrySlug.parse('feat:toughness'),
      item: item(0, []),
      held: new Set(['feat:toughness']),
    });

    expect(refusal).toBe(FormulaGrantRefusal.NoGrant);
  });

  test('counts the formulas a feat taught', () => {
    expect(formulasFromFeat(withFormulasFromFeat(3), FEAT)).toHaveLength(3);
  });

  test.each([
    ['a common item of level 0', item(0, []), true],
    ['a common item of level 1', item(1, []), false],
    ['an uncommon item of level 0', item(0, [], Rarity.Uncommon), false],
  ])("the basic crafter's book holds %s: %p", (_name, granted, expected) => {
    expect(isStartingFormula(CORE_FORMULA_GRANTS, granted)).toBe(expected);
  });

  test.each([
    ['the feat is held', ALCHEMICAL, false],
    ['the feat is gone', MAGICAL, true],
    ['the feat is not in any pack', undefined, false],
  ])('isLapsed when %s', (_name, slug, expected) => {
    expect(isLapsed(CORE_FORMULA_GRANTS, slug, HELD)).toBe(expected);
  });

  test.each([
    { name: 'below what the feat grants', slug: ALCHEMICAL, already: 3, expected: false },
    { name: 'at what the feat grants', slug: ALCHEMICAL, already: 4, expected: true },
    { name: 'a feat that grants nothing', slug: TOUGHNESS, already: 4, expected: false },
  ])('featFormulasFull is $expected for $name', ({ slug, already, expected }) => {
    expect(featFormulasFull(CORE_FORMULA_GRANTS, { document: withFormulasFromFeat(already), feat: FEAT, slug })).toBe(
      expected,
    );
  });
});
