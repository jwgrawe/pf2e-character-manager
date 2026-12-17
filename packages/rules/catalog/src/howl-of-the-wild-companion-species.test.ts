import { describe, expect, test } from 'bun:test';

import { contentPackFromContents } from '@pioneer/rules/rule-elements';
import { ContentKind } from '@pioneer/rules/sdk';

import { howlOfTheWildPack } from './json-packs';

const PACK = await howlOfTheWildPack();

const ENTRIES = contentPackFromContents(PACK).otherEntries;

const SPECIES = ENTRIES.filter(({ kind }) => kind === ContentKind.CompanionSpecies);

function named(name: string): (typeof SPECIES)[number] | undefined {
  return SPECIES.find((entry) => entry.name === name);
}

function supportRulesOf(name: string): ReadonlyArray<unknown> | undefined {
  const data = named(name)?.data;

  return data !== undefined && 'block' in data ? data.block.supportRules : undefined;
}

function attackLinesBySpecies(): Record<string, Array<string>> {
  return Object.fromEntries(
    SPECIES.map(({ name, data }) => [
      String(name),
      ('block' in data ? data.block.attacks : []).map(
        ({ slug, traits, damage }) => `${slug}|${traits.join(',')}|${damage.dice}${damage.die} ${damage.damageType}`,
      ),
    ]),
  );
}

describe('Howl of the Wild companion species', () => {
  test('holds the nineteen animal companions of Howl of the Wild pages 90 to 95, a Medium or Large one as two entries', () => {
    expect(SPECIES.map(({ name }) => String(name)).toSorted()).toEqual(
      [
        'Antelope',
        'Antelope (Large)',
        'Elk',
        'Elk (Large)',
        'Flying Squirrel',
        'Giant Eel',
        'Giant Frog',
        'Giant Wasp',
        'Giraffe',
        'Griffon',
        'Hippocampus',
        'Hippogriff',
        'Kangaroo',
        'Mole',
        'Mongoose',
        'Orca',
        'Riding Tarantula',
        'Roc',
        'Salamander',
        'Shotalashu',
        'Shotalashu (Large)',
        'Umbrella Mushroom',
      ].toSorted(),
    );
  });

  test('every attack matches the Archives of Nethys animal companion pages', () => {
    // Read from AnimalCompanions.aspx?ID=84-102 (not the book): each attack as slug, traits, dice and damage type.
    const expected = {
      Antelope: ['horns|finesse|1d6 piercing', 'hoof|agile,finesse|1d4 bludgeoning'],
      'Antelope (Large)': ['horns|finesse|1d6 piercing', 'hoof|agile,finesse|1d4 bludgeoning'],
      Elk: ['antlers||1d8 piercing', 'hoof|agile|1d6 bludgeoning'],
      'Elk (Large)': ['antlers||1d8 piercing', 'hoof|agile|1d6 bludgeoning'],
      'Flying Squirrel': ['jaws|finesse|1d6 piercing', 'claw|agile,finesse|1d4 slashing'],
      'Giant Eel': ['jaws||1d8 piercing'],
      'Giant Frog': ['jaws||1d8 piercing', 'tongue|reach|1d4 bludgeoning'],
      'Giant Wasp': ['stinger|finesse|1d6 piercing'],
      Giraffe: ['hoof|agile|1d6 bludgeoning', 'neck|nonlethal,reach|1d4 bludgeoning'],
      Griffon: ['beak||1d8 piercing', 'talon|agile|1d6 slashing'],
      Hippocampus: ['tail||1d6 bludgeoning'],
      Hippogriff: ['beak||1d6 piercing', 'talon|agile|1d4 slashing'],
      Kangaroo: ['foot|agile|1d6 bludgeoning'],
      Mole: ['jaws||1d8 piercing', 'claw|agile|1d6 slashing'],
      Mongoose: ['jaws|finesse|1d6 piercing', 'claw|agile,finesse|1d4 slashing'],
      Orca: ['jaws||1d8 piercing'],
      'Riding Tarantula': ['fangs|finesse|1d6 piercing', 'leg|agile,finesse|1d4 piercing'],
      Roc: ['beak||1d10 piercing', 'talon|agile|1d8 slashing'],
      Salamander: ['tail||1d6 bludgeoning', 'jaws||1d4 piercing'],
      Shotalashu: ['claw|agile|1d6 slashing'],
      'Shotalashu (Large)': ['claw|agile|1d6 slashing'],
      'Umbrella Mushroom': ['stalk||1d8 bludgeoning'],
    } satisfies Record<string, Array<string>>;

    expect(attackLinesBySpecies()).toEqual(expected);
  });

  test('a Medium or Large companion is two entries over one block', () => {
    expect(named('Elk')?.data).toMatchObject({ block: { size: 'medium', speed: 30, ancestryHp: 8 } });
    expect(named('Elk (Large)')?.data).toMatchObject({ block: { size: 'large', speed: 30, ancestryHp: 8 } });
    expect(named('Antelope')?.data).toMatchObject({ block: { size: 'medium', speed: 40 } });
    expect(named('Shotalashu (Large)')?.data).toMatchObject({ block: { size: 'large', speed: 40 } });
  });

  test('the giraffe is Large, 35 feet, with 8 Hit Points and a neck that reaches', () => {
    expect(named('Giraffe')?.data).toMatchObject({
      block: {
        size: 'large',
        speed: 35,
        ancestryHp: 8,
        extraSkill: 'intimidation',
        attributes: { str: 3, dex: 2, con: 2, int: -4, wis: 1, cha: 0 },
        special: ['mount', 'neck reach 10 feet'],
      },
    });
  });

  test('swim, fly, climb and burrow Speeds sit beside the land Speed', () => {
    expect(named('Giant Eel')?.data).toMatchObject({ block: { speed: 10, movement: { swim: 40 } } });
    expect(named('Giant Frog')?.data).toMatchObject({ block: { speed: 20, movement: { climb: 20, swim: 25 } } });
    expect(named('Griffon')?.data).toMatchObject({ block: { speed: 25, movement: { fly: 60 } } });
    expect(named('Mongoose')?.data).toMatchObject({ block: { speed: 25, movement: { burrow: 10 } } });
  });

  test('senses are structured', () => {
    expect(named('Mole')?.data).toMatchObject({
      block: { senses: ['low-light vision', 'scent (imprecise, 30 feet)'] },
    });
    expect(named('Giant Wasp')?.data).toMatchObject({ block: { senses: ['darkvision'] } });
  });

  test('support benefit and advanced maneuver are structured, with rule elements', () => {
    expect(named('Elk')?.data).toMatchObject({
      block: { maneuver: 'Antler Catapult', support: expect.stringContaining('frightened 1') },
    });
    expect(supportRulesOf('Elk')).toMatchObject([
      { key: 'HitEffect', effect: { kind: 'condition', condition: 'frightened' } },
    ]);
    expect(supportRulesOf('Antelope')).toHaveLength(2);
    expect(supportRulesOf('Giant Frog')).toMatchObject([{ key: 'ReactionBlock', unlessLevelHigher: true }]);

    const lacking = SPECIES.filter(
      ({ data }) =>
        !('block' in data) ||
        data.block.support === undefined ||
        data.block.maneuver === undefined ||
        (data.block.supportRules ?? []).length === 0,
    ).map(({ name }) => String(name));

    expect(lacking).toEqual([]);
  });

  test('each species names an advanced maneuver action of the pack, named for its maneuver', () => {
    const actions = ENTRIES.filter(({ kind }) => kind === ContentKind.Action);

    const mismatched = SPECIES.flatMap(({ name, data }) => {
      const block = 'block' in data ? data.block : undefined;
      const action = actions.find(({ slug }) => slug === block?.maneuverAction);

      return action !== undefined && String(action.name) === block?.maneuver ? [] : [String(name)];
    });

    expect(mismatched).toEqual([]);
  });

  test('a shotalashu is a beast and an umbrella mushroom a fungus, both uncommon', () => {
    expect(named('Shotalashu')).toMatchObject({ rarity: 'uncommon', traits: ['beast', 'minion'] });
    expect(named('Umbrella Mushroom')).toMatchObject({ rarity: 'uncommon', traits: ['fungus', 'minion'] });
    expect(named('Elk')).toMatchObject({ rarity: 'common', traits: ['animal', 'minion'] });
  });
});
