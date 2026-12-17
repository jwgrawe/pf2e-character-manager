import { describe, expect, test } from 'bun:test';

import { ReferencePath } from '@pioneer/rules/formula';

import { knownReference, REFERENCE_CATALOGUE, ReferenceKind } from './formula-reference';
import { FOUNDRY_REFERENCES, fromFoundryPath } from './foundry-reference';
import type { JsonValue } from './json-bounds';

const known = (path: string): JsonValue => knownReference(ReferencePath.parse(path));
const translated = (path: string): string | undefined => fromFoundryPath(ReferencePath.parse(path));

describe('formula reference vocabulary', () => {
  test.each([
    ['level', { kind: ReferenceKind.Level }],
    ['attr.str', { kind: ReferenceKind.AttributeModifier, attribute: 'str' }],
    ['attr.dex', { kind: ReferenceKind.AttributeModifier, attribute: 'dex' }],
    ['attr.dex.capped', { kind: ReferenceKind.CappedDexterity }],
    ['attr.key', { kind: ReferenceKind.KeyAttributeModifier }],
    ['ancestry.hp', { kind: ReferenceKind.AncestryHitPoints }],
    ['ancestry.speed', { kind: ReferenceKind.AncestrySpeed }],
    ['class.hp', { kind: ReferenceKind.ClassHitPoints }],
    ['prof.ac', { kind: ReferenceKind.ProficiencyBonus, selector: 'ac' }],
    ['prof.save.fortitude', { kind: ReferenceKind.ProficiencyBonus, selector: 'save:fortitude' }],
    ['prof.skill.lore.sailing', { kind: ReferenceKind.ProficiencyBonus, selector: 'skill:lore:sailing' }],
    ['rank.attack.martial', { kind: ReferenceKind.ProficiencyRank, selector: 'attack:martial' }],
    ['stat.spell-attack.arcane', { kind: ReferenceKind.Statistic, selector: 'spell-attack:arcane' }],
    ['item.level', { kind: ReferenceKind.ItemLevel }],
    ['item.value', { kind: ReferenceKind.ItemValue }],
    ['item.origin.level', { kind: ReferenceKind.ItemOriginLevel }],
    ['item.rank', { kind: ReferenceKind.ItemRank }],
    ['flag.consumeFear', { kind: ReferenceKind.Flag, flag: 'consumeFear' }],
    ['flag.corrosiveBody.rank', { kind: ReferenceKind.Flag, flag: 'corrosiveBody.rank' }],
    ['weapon.attr', { kind: ReferenceKind.WeaponAttributeModifier }],
    ['weapon.prof', { kind: ReferenceKind.WeaponProficiencyBonus }],
    ['spellcasting.attr', { kind: ReferenceKind.SpellcastingAttributeModifier }],
    ['spellcasting.prof', { kind: ReferenceKind.SpellcastingProficiencyBonus }],
    ['rank.spellcasting.arcane', { kind: ReferenceKind.ProficiencyRank, selector: 'spellcasting:arcane' }],
  ])('@%s is known', (path, reference) => {
    expect(known(path)).toStrictEqual(reference);
  });

  test.each([
    'actor.level',
    'actor.abilities.str.mod',
    'attr',
    'attr.luck',
    'attr.STR',
    'attr.str.capped',
    'attr.dex.capped.extra',
    'attr.key.mod',
    'ancestry',
    'ancestry.hp.max',
    'class.speed',
    'level.value',
    'prof',
    'prof.Save',
    'prof.save.-fortitude',
    'rank.save_fortitude',
    'stat',
    'item.badge.value',
    'item.value.value',
    'flag',
    'weapon',
    'weapon.prof.martial',
    'spellcasting.tradition',
  ])('@%s is unknown', (path) => {
    expect(known(path)).toBeUndefined();
  });

  test('only the item references read the item', () => {
    const itemScoped = Object.entries(REFERENCE_CATALOGUE)
      .filter(([, definition]) => definition.scope === 'item')
      .map(([kind]) => kind);

    expect(itemScoped).toStrictEqual([
      ReferenceKind.ItemLevel,
      ReferenceKind.ItemValue,
      ReferenceKind.ItemOriginLevel,
      ReferenceKind.ItemRank,
    ]);
  });

  test.each([
    [
      'weapon',
      [ReferenceKind.WeaponAttributeModifier, ReferenceKind.WeaponDamageModifier, ReferenceKind.WeaponProficiencyBonus],
    ],
    ['spellcasting', [ReferenceKind.SpellcastingAttributeModifier, ReferenceKind.SpellcastingProficiencyBonus]],
  ])('only the %s references read a %s', (scope, kinds) => {
    const scoped = Object.entries(REFERENCE_CATALOGUE)
      .filter(([, definition]) => definition.scope === scope)
      .map(([kind]) => kind);

    expect(scoped).toStrictEqual(kinds);
  });
});

describe('Foundry reference translation', () => {
  test.each([
    ['actor.level', 'level'],
    ['actor.system.details.level.value', 'level'],
    ['actor.abilities.cha.mod', 'attr.cha'],
    ['actor.system.abilities.dex.mod', 'attr.dex'],
    ['actor.skills.athletics.rank', 'rank.skill.athletics'],
    ['actor.system.skills.athletics.rank', 'rank.skill.athletics'],
    ['actor.saves.reflex.rank', 'rank.save.reflex'],
    ['actor.perception.rank', 'rank.perception'],
    ['actor.system.proficiencies.attacks.martial.rank', 'rank.attack.martial'],
    ['actor.system.proficiencies.defenses.heavy.rank', 'rank.defense.heavy'],
    ['actor.system.proficiencies.spellcasting.rank', 'rank.spellcasting'],
    ['actor.system.attributes.ancestryhp', 'ancestry.hp'],
    ['actor.ancestry.system.hp', 'ancestry.hp'],
    ['actor.ancestry.system.speed', 'ancestry.speed'],
    ['actor.system.movement.speeds.land.value', 'stat.speed.land'],
    ['actor.system.movement.speeds.swim.value', 'stat.speed.swim'],
    ['item.system.badge.value', 'item.value'],
    ['actor.system.attributes.classhp', 'class.hp'],
    ['actor.class.system.hp', 'class.hp'],
    ['item.level', 'item.level'],
    ['item.system.level.value', 'item.level'],
    ['item.badge.value', 'item.value'],
    ['item.system.value.value', 'item.value'],
  ])('@%s becomes @%s', (foundry, pioneer) => {
    expect(translated(foundry)).toBe(pioneer);
  });

  test.each(['actor.abilities.luck.mod', 'actor.skills.Athletics.rank', 'item.badge.max', 'level', 'actor.hp'])(
    '@%s has no translation',
    (foundry) => {
      expect(translated(foundry)).toBeUndefined();
    },
  );

  test('every Foundry spelling translates to a path in the catalogue', () => {
    const paths = FOUNDRY_REFERENCES.map(({ foundry }) =>
      foundry
        .replace('<attribute>', 'wis')
        .replace('<skill>', 'stealth')
        .replace('<save>', 'will')
        .replace('<category>', 'simple')
        .replace('<tradition>', 'occult')
        .replace('<flag>', 'consumeFear')
        .replace('<movement>', 'swim'),
    );

    expect(paths.filter((path) => translated(path) === undefined)).toStrictEqual([]);
  });
});
