import { describe, expect, test } from 'bun:test';

import type { JsonValue } from '@pioneer/rules/core';
import { RulesMessage, SOURCE_SLUG_MAX } from '@pioneer/rules/core';
import { FormulaMessage } from '@pioneer/rules/formula';
import { predicateTable } from '@pioneer/rules/sdk/testing';
import { fieldIssues, message, ValidationMessage } from '@pioneer/shared/kernel';
import type { FieldIssue } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { RuleElement } from './rule-element';
import { ruleElementExamples } from './testing/rule-element-examples';

function issues(value: JsonValue): ReadonlyArray<FieldIssue> {
  const result = RuleElement.safeParse(value);

  return result.success ? [] : fieldIssues(result.error.issues);
}

describe('RuleElement', () => {
  test.each(ruleElementExamples)('reads %o and encodes it back unchanged', (example) => {
    const encoded: unknown = z.encode(RuleElement, RuleElement.parse(example));
    expect(encoded).toStrictEqual(example);
  });

  test('an unknown key names the key', () => {
    expect(issues({ key: 'ActiveEffectLike', path: 'system.attributes.ac.value' })).toStrictEqual([
      { path: ['key'], message: message(RulesMessage.UnknownElement, { key: 'ActiveEffectLike' }) },
    ]);
  });

  test('a missing key points at key', () => {
    expect(issues({ selectors: ['ac'], value: 1 })).toStrictEqual([
      { path: ['key'], message: message(ValidationMessage.InvalidValue) },
    ]);
  });

  test('an unknown field points at the field', () => {
    expect(issues({ key: 'DexterityCap', value: 1, label: 'Armor' })).toStrictEqual([
      { path: ['label'], message: message(ValidationMessage.UnrecognizedKeys, { count: 1, keys: 'label' }) },
    ]);
  });

  test('a problem inside the predicate points into it', () => {
    expect(issues({ key: 'DexterityCap', value: 1, predicate: predicateTable(['self:armor', 'Heavy']) })).toStrictEqual(
      [{ path: ['predicate', 'nodes', 1], message: message(RulesMessage.RollOptionFormat) }],
    );
  });

  test('a modifier needs a target', () => {
    expect(issues({ key: 'FlatModifier', selectors: [], type: 'item', value: 1 })).toStrictEqual([
      { path: ['selectors'], message: message(ValidationMessage.TooSmall, { origin: 'array', minimum: 1 }) },
    ]);
  });

  test('a modifier type outside the closed set points at type', () => {
    expect(issues({ key: 'FlatModifier', selectors: ['ac'], type: 'luck', value: 1 })).toStrictEqual([
      { path: ['type'], message: message(ValidationMessage.InvalidValue) },
    ]);
  });

  test('an attribute modifier names its attribute', () => {
    expect(issues({ key: 'FlatModifier', selectors: ['ac'], type: 'attribute', value: 1 })).toStrictEqual([
      { path: ['attribute'], message: message(ValidationMessage.InvalidValue) },
    ]);
  });

  test('only an attribute modifier may name an attribute', () => {
    expect(issues({ key: 'FlatModifier', selectors: ['ac'], type: 'item', attribute: 'dex', value: 1 })).toStrictEqual([
      { path: ['attribute'], message: message(ValidationMessage.UnrecognizedKeys, { count: 1, keys: 'attribute' }) },
    ]);
  });

  test('a modifier value is a whole number or a formula', () => {
    expect(issues({ key: 'DexterityCap', value: 1.5 })).toStrictEqual([
      { path: ['value'], message: message(ValidationMessage.NoMatch) },
    ]);
  });

  test.each([
    { key: 'AdjustModifier', selectors: ['ac'], mode: 'add', value: 1, suppress: true },
    { key: 'AdjustModifier', selectors: ['ac'], mode: 'add' },
    { key: 'AdjustModifier', selectors: ['ac'] },
  ])('an adjustment sets a mode and value, or suppresses: %o', (element) => {
    expect(issues(element)).toStrictEqual([{ path: [], message: message(RulesMessage.AdjustModeOrSuppress) }]);
  });

  test('a multiple attack penalty is never a bonus', () => {
    expect(issues({ key: 'MultipleAttackPenalty', selectors: ['strike-attack-roll'], value: 1 })).toStrictEqual([
      { path: ['value'], message: message(ValidationMessage.TooBig, { origin: 'number', maximum: 0 }) },
    ]);
  });

  test('only a toggle offers suboptions', () => {
    const element = { key: 'RollOption', option: 'self:stance', suboptions: [{ value: 'a', label: 'A' }] };
    expect(issues(element)).toStrictEqual([
      { path: ['suboptions'], message: message(RulesMessage.SuboptionsNeedToggle) },
    ]);
  });

  test('an item alteration mode must suit its property', () => {
    const element = {
      key: 'ItemAlteration',
      items: predicateTable([]),
      property: 'traits',
      mode: 'multiply',
      value: 'agile',
    };

    expect(issues(element)).toStrictEqual([{ path: ['mode'], message: message(ValidationMessage.InvalidValue) }]);
  });

  test('a damage die an item alteration names must be a die size: the value is reported', () => {
    const faces = (mode: string, value: JsonValue): JsonValue => ({
      key: 'ItemAlteration',
      items: predicateTable([]),
      property: 'damage-dice-faces',
      mode,
      value,
    });

    for (const mode of ['upgrade', 'downgrade', 'override']) {
      expect(issues(faces(mode, 7))).toStrictEqual([
        { path: ['value'], message: message(RulesMessage.ItemAlterationDieSize, { value: 7 }) },
      ]);
      expect(issues(faces(mode, 12))).toStrictEqual([]);
    }

    // A step (add 2) or a formula is worked out where it is applied, and reported there when it names no die.
    expect(issues(faces('add', 2))).toStrictEqual([]);
    expect(issues(faces('upgrade', '@item.level'))).toStrictEqual([]);
    expect(issues({ ...(faces('upgrade', 7) as object), property: 'hardness' } as JsonValue)).toStrictEqual([]);
  });

  test('a Change targets one statistic, never a list', () => {
    expect(issues({ key: 'Change', selector: ['ac'], mode: 'add', value: 1 })).toStrictEqual([
      { path: ['selector'], message: message(ValidationMessage.InvalidType, { expected: 'string' }) },
    ]);
  });

  test('a proficiency raise never lowers to untrained', () => {
    expect(issues({ key: 'Proficiency', selector: 'perception', rank: 'untrained' })).toStrictEqual([
      { path: ['rank'], message: message(ValidationMessage.InvalidValue) },
    ]);
  });

  test('a martial proficiency links only to a weapon or armour category', () => {
    expect(
      issues({ key: 'MartialProficiency', slug: 'bombs', definition: predicateTable([]), sameAs: 'bomb' }),
    ).toStrictEqual([{ path: ['sameAs'], message: message(ValidationMessage.InvalidValue) }]);
  });

  test('a martial proficiency defines what it covers', () => {
    expect(issues({ key: 'MartialProficiency', slug: 'firearms' })).toStrictEqual([
      { path: ['definition'], message: message(ValidationMessage.InvalidType, { expected: 'object' }) },
    ]);
  });

  test('a formula field reports a bad formula at its path, with the position', () => {
    expect(issues({ key: 'FlatModifier', selectors: ['ac'], type: 'item', value: '1 + @actor.level' })).toStrictEqual([
      {
        path: ['value'],
        message: message(RulesMessage.FoundryReference, { found: '@actor.level', suggestion: '@level', position: 5 }),
      },
    ]);
    expect(issues({ key: 'Change', selector: 'speed:land', mode: 'add', value: 'floor(@level' })).toStrictEqual([
      { path: ['value'], message: message(FormulaMessage.UnexpectedEnd, { position: 13 }) },
    ]);
  });

  test('a martial proficiency rank may be a formula, checked like any other', () => {
    const element = {
      key: 'MartialProficiency',
      slug: 'firearms',
      definition: predicateTable(['item:group:firearm']),
    };

    expect(issues({ ...element, value: 'ternary(gte(@level, 5), 2, 1)' })).toStrictEqual([]);
    expect(issues({ ...element, value: '@rank.attack.martial' })).toStrictEqual([]);
    expect(issues({ ...element, value: '@actor.rank' })).toStrictEqual([
      { path: ['value'], message: message(RulesMessage.UnknownReference, { found: '@actor.rank', position: 1 }) },
    ]);
  });

  test('a weakness or resistance may name a material or rune as well as a damage type', () => {
    expect(issues({ key: 'Weakness', type: ['cold-iron', 'ghost-touch', 'fire'], value: 5 })).toStrictEqual([]);
  });

  test('a weakness or resistance is at least 1', () => {
    expect(issues({ key: 'Resistance', type: ['fire'], value: 0 })).toMatchObject([{ path: ['value'] }]);
  });

  test('a defence names at least one type', () => {
    expect(issues({ key: 'Immunity', type: [] })).toMatchObject([{ path: ['type'] }]);
  });

  test('a spellcasting entry slug leaves room in its statistics selectors', () => {
    const entry = { key: 'SpellcastingEntry', tradition: 'arcane', attribute: 'int', preparation: 'prepared' };
    expect(issues({ ...entry, slug: 'a'.repeat(SOURCE_SLUG_MAX) })).toStrictEqual([]);
    expect(issues({ ...entry, slug: 'a'.repeat(SOURCE_SLUG_MAX + 1) })).toStrictEqual([
      { path: ['slug'], message: message(RulesMessage.SpellcastingSlugLength, { maximum: SOURCE_SLUG_MAX }) },
    ]);
  });

  test('a spellcasting entry names one of the four traditions', () => {
    const entry = { key: 'SpellcastingEntry', slug: 'elemental', attribute: 'cha', preparation: 'innate' };
    expect(issues({ ...entry, tradition: 'elemental' })).toStrictEqual([
      { path: ['tradition'], message: message(ValidationMessage.InvalidValue) },
    ]);
  });

  test('a sense names a sense entry by id, with a known acuity and a range above 0', () => {
    const sense = { key: 'Sense', sense: '279973df-e7b9-5fa1-9bb6-1cfdc54b82b6' };
    expect(issues({ ...sense, sense: 'scent' })).toMatchObject([{ path: ['sense'] }]);
    expect(issues({ ...sense, acuity: 'keen' })).toMatchObject([{ path: ['acuity'] }]);
    expect(issues({ ...sense, range: 0 })).toMatchObject([{ path: ['range'] }]);
  });

  test('spell slots name a rank from 1 to 10, cantrips or the highest', () => {
    const slots = { key: 'SpellSlots', entry: 'wizard', value: 1 };
    expect(issues({ ...slots, rank: 10 })).toStrictEqual([]);
    expect(issues({ ...slots, rank: 11 })).toMatchObject([{ path: ['rank'] }]);
    expect(issues({ ...slots, rank: 0 })).toMatchObject([{ path: ['rank'] }]);
    expect(issues({ ...slots, rank: 'lowest' })).toMatchObject([{ path: ['rank'] }]);
  });

  test('spell slots add at least one', () => {
    const slots = { key: 'SpellSlots', entry: 'wizard', rank: 1 };
    expect(issues({ ...slots, value: 0 })).toMatchObject([{ path: ['value'] }]);
    expect(issues({ ...slots, value: 1.5 })).toMatchObject([{ path: ['value'] }]);
  });
});
