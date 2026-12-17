import { describe, expect, test } from 'bun:test';

import { ActionData } from './action';
import { EntrySlug } from './content-id';
import {
  FamiliarAbilityData,
  familiarAbilityOf,
  FamiliarAbilityType,
  FamiliarPrerequisiteType,
} from './familiar-ability';

describe('familiarAbilityOf', () => {
  test.each(['action:familiar-focus', 'action:spell-battery', 'action:lifelink'])('%s is a master ability', (slug) => {
    expect(familiarAbilityOf(EntrySlug.parse(slug)).type).toBe(FamiliarAbilityType.Master);
  });

  test.each(['action:tough', 'action:speech', 'action:not-listed'])('%s is a familiar ability', (slug) => {
    expect(familiarAbilityOf(EntrySlug.parse(slug))).toEqual({ type: FamiliarAbilityType.Familiar });
  });
});

describe('ActionData.familiarAbility', () => {
  test('is optional and takes a type', () => {
    expect(ActionData.safeParse({}).success).toBe(true);
    expect(ActionData.safeParse({ familiarAbility: { type: 'master' } }).success).toBe(true);
  });

  test('refuses an unknown type or extra fields', () => {
    expect(ActionData.safeParse({ familiarAbility: { type: 'pet' } }).success).toBe(false);
    expect(ActionData.safeParse({ familiarAbility: { type: 'master', extra: 1 } }).success).toBe(false);
  });
});

const of = (slug: string): FamiliarAbilityData => familiarAbilityOf(EntrySlug.parse(slug));

describe('familiar ability prerequisites', () => {
  test('an ability that states none has none', () => {
    expect(of('action:tough')).toEqual({ type: FamiliarAbilityType.Familiar });
  });

  test('Kinspeech needs an animal familiar, speech and level 6', () => {
    const expected = FamiliarAbilityData.parse({
      type: 'familiar',
      prerequisites: [
        { type: FamiliarPrerequisiteType.FamiliarKind, kind: 'animal' },
        { type: FamiliarPrerequisiteType.Ability, ability: 'action:speech' },
        { type: FamiliarPrerequisiteType.Level, level: 6 },
      ],
    });

    expect(of('action:kinspeech')).toEqual(expected);
  });

  test('Spirit Touch needs the Spell Delivery master ability', () => {
    expect(of('action:spirit-touch').prerequisites).toEqual([
      { type: FamiliarPrerequisiteType.Ability, ability: EntrySlug.parse('action:spell-delivery') },
    ]);
  });

  test('every hex familiar ability needs hex cantrips', () => {
    expect(of('action:familiar-of-balanced-luck').prerequisites).toEqual([
      { type: FamiliarPrerequisiteType.Feature, feature: 'hex-cantrips' },
    ]);
  });

  test('every prerequisite an ability gets is valid data', () => {
    const slugs = ['action:spell-battery', 'action:versatile-form', 'action:lab-assistant', 'action:major-resistance'];

    for (const slug of slugs) {
      expect(FamiliarAbilityData.safeParse(of(slug)).success).toBe(true);
    }
  });

  test('refuses an empty list, an unknown type and a stray field', () => {
    expect(FamiliarAbilityData.safeParse({ type: 'familiar', prerequisites: [] }).success).toBe(false);
    expect(FamiliarAbilityData.safeParse({ type: 'familiar', prerequisites: [{ type: 'mood' }] }).success).toBe(false);
    expect(
      FamiliarAbilityData.safeParse({ type: 'familiar', prerequisites: [{ type: 'level', level: 6, extra: 1 }] })
        .success,
    ).toBe(false);
  });
});
