import { describe, expect, test } from 'bun:test';

import { contentPackFromContents } from '@pioneer/rules/rule-elements';
import { ContentKind } from '@pioneer/rules/sdk';

import { rageOfElementsPack } from './json-packs';

const PACK = await rageOfElementsPack();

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

describe('Rage of Elements companion species', () => {
  test('holds the six elementals of Rage of Elements pages 40 and 41', () => {
    expect(SPECIES.map(({ name }) => String(name)).toSorted()).toEqual([
      'Air Elemental',
      'Earth Elemental',
      'Fire Elemental',
      'Metal Elemental',
      'Water Elemental',
      'Wood Elemental',
    ]);
  });

  test('every attack matches the Archives of Nethys animal companion pages', () => {
    // Read from AnimalCompanions.aspx?ID=60-65 (not the book): each attack as slug, traits, dice and damage type.
    const expected = {
      'Air Elemental': ['gust|finesse|1d6 bludgeoning'],
      'Earth Elemental': ['fist||1d8 bludgeoning'],
      'Fire Elemental': ['tendril|agile,finesse|1d6 fire'],
      'Metal Elemental': ['spike||1d8 piercing'],
      'Water Elemental': ['wave||1d8 bludgeoning'],
      'Wood Elemental': ['branch||1d8 bludgeoning'],
    } satisfies Record<string, Array<string>>;

    expect(attackLinesBySpecies()).toEqual(expected);
  });

  test('each elemental has its own Hit Points, skill and Speeds', () => {
    expect(named('Air Elemental')?.data).toMatchObject({
      block: { ancestryHp: 4, extraSkill: 'stealth', speed: 0, movement: { fly: 50 } },
    });
    expect(named('Earth Elemental')?.data).toMatchObject({
      block: { ancestryHp: 10, extraSkill: 'survival', speed: 20, movement: { burrow: 10 } },
    });
    expect(named('Fire Elemental')?.data).toMatchObject({ block: { ancestryHp: 4, speed: 25 } });
    expect(named('Metal Elemental')?.data).toMatchObject({ block: { ancestryHp: 8, speed: 25 } });
    expect(named('Water Elemental')?.data).toMatchObject({
      block: { ancestryHp: 6, speed: 15, movement: { swim: 35 } },
    });
    expect(named('Wood Elemental')?.data).toMatchObject({
      block: { ancestryHp: 8, speed: 25, movement: { climb: 25 } },
    });
  });

  test('all six are Small, darkvision, uncommon elementals', () => {
    const odd = SPECIES.filter(
      ({ data, rarity, traits }) =>
        !('block' in data) ||
        data.block.size !== 'small' ||
        data.block.senses?.join(',') !== 'darkvision' ||
        rarity !== 'uncommon' ||
        !traits.map(String).includes('elemental'),
    ).map(({ name }) => String(name));

    expect(odd).toEqual([]);
  });

  test('immunities, weaknesses and resistances are structured as special lines', () => {
    expect(named('Fire Elemental')?.data).toMatchObject({
      block: { special: ['Immunities fire', "Weaknesses cold and water (equal to the fire elemental's level)"] },
    });
    expect(named('Water Elemental')?.data).toMatchObject({
      block: { special: ["Resistances fire (equal to the water elemental's level)"] },
    });
  });

  test('support benefits read the reach and tier options', () => {
    expect(supportRulesOf('Fire Elemental')).toMatchObject([
      { key: 'DamageDice', damageType: 'fire', category: 'persistent', diceNumber: 1, dieSize: 'd6' },
      { key: 'DamageDice', damageType: 'fire', category: 'persistent', diceNumber: 2, dieSize: 'd6' },
    ]);
    expect(supportRulesOf('Metal Elemental')).toMatchObject([{ damageType: 'bleed' }, { damageType: 'bleed' }]);
    expect(supportRulesOf('Earth Elemental')).toMatchObject([
      { key: 'HitEffect', effect: { kind: 'first-square-difficult-terrain' } },
    ]);
    expect(supportRulesOf('Wood Elemental')).toMatchObject([
      { effect: { kind: 'speed-penalty', feet: 5 } },
      { effect: { kind: 'speed-penalty', feet: 10 }, trigger: 'critical' },
    ]);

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
});
