import { describe, expect, test } from 'bun:test';

import { contentPackFromContents } from '@pioneer/rules/rule-elements';
import { ContentKind } from '@pioneer/rules/sdk';

import { playerCorePack } from './json-packs';

const PACK = await playerCorePack();

const SPECIES = contentPackFromContents(PACK).otherEntries.filter(({ kind }) => kind === ContentKind.CompanionSpecies);

function rules(name: string): ReadonlyArray<unknown> | undefined {
  const data = named(name)?.data;

  return data !== undefined && 'block' in data ? data.block.supportRules : undefined;
}

function named(name: string): (typeof SPECIES)[number] | undefined {
  return SPECIES.find((entry) => entry.name === name);
}

describe('Player Core companion species', () => {
  test('holds the sixteen animal companions of Player Core pages 206 to 210', () => {
    expect(SPECIES.map(({ name }) => String(name)).toSorted()).toEqual(
      [
        'Ape',
        'Arboreal Sapling',
        'Badger',
        'Bat',
        'Bear',
        'Bird',
        'Boar',
        'Cat',
        'Crocodile',
        'Dromaeosaur',
        'Horse',
        'Horse (Large)',
        'Riding Drake',
        'Scorpion',
        'Shark',
        'Snake',
        'Wolf',
      ].toSorted(),
    );
  });

  test('senses and special rules are structured', () => {
    expect(named('Bear')?.data).toMatchObject({
      block: { senses: ['low-light vision', 'scent (imprecise, 30 feet)'] },
    });
    expect(named('Horse')?.data).toMatchObject({ block: { special: ['mount'] } });
  });

  test('support benefit and advanced maneuver are structured', () => {
    expect(named('Ape')?.data).toMatchObject({ block: { maneuver: 'Frightening Display' } });
    expect(named('Bear')?.data).toMatchObject({
      block: { support: expect.stringContaining('1d8 slashing damage from the bear') },
    });

    const lacking = SPECIES.filter(
      ({ data }) => !('block' in data) || data.block.support === undefined || data.block.maneuver === undefined,
    ).map(({ name }) => String(name));

    expect(lacking).toEqual([]);
  });

  test('support rules read the tier and reach options', () => {
    expect(rules('Bear')).toHaveLength(2);
    expect(rules('Ape')).toMatchObject([{ key: 'HitEffect', effect: { kind: 'condition', condition: 'frightened' } }]);
    expect(rules('Wolf')).toHaveLength(2);

    for (const { name, data } of SPECIES) {
      expect('block' in data && (data.block.supportRules ?? []).length > 0, String(name)).toBe(true);
    }
  });

  test('the wolf reads the creatures it threatens, as its Support Benefit does', () => {
    expect(JSON.stringify(rules('Wolf'))).not.toContain('target:in-companion-reach');
    expect(JSON.stringify(rules('Wolf'))).toContain('target:threatened-by-companion');
  });

  test('each species names an advanced maneuver action of the pack, named for its maneuver', () => {
    const actions = contentPackFromContents(PACK).otherEntries.filter(({ kind }) => kind === ContentKind.Action);

    const mismatched = SPECIES.flatMap(({ name, data }) => {
      const block = 'block' in data ? data.block : undefined;
      const action = actions.find(({ slug }) => slug === block?.maneuverAction);

      return action !== undefined && String(action.name) === block?.maneuver ? [] : [String(name)];
    });

    expect(mismatched).toEqual([]);
  });

  test('a horse is Medium or Large, as two entries over one block', () => {
    expect(named('Horse')?.data).toMatchObject({ block: { size: 'medium', speed: 40 } });
    expect(named('Horse (Large)')?.data).toMatchObject({ block: { size: 'large', speed: 40 } });
  });

  test('the bear is Small, 35 feet, with 8 Hit Points, jaws and an agile claw', () => {
    expect(named('Bear')?.data).toMatchObject({
      block: {
        size: 'small',
        speed: 35,
        ancestryHp: 8,
        extraSkill: 'intimidation',
        attributes: { str: 3, dex: 2, con: 2, int: -4, wis: 1, cha: 0 },
        attacks: [
          { slug: 'jaws', damage: { dice: 1, die: 'd8', damageType: 'piercing' } },
          { slug: 'claw', damage: { dice: 1, die: 'd6', damageType: 'slashing' } },
        ],
      },
    });
  });

  test('attacks carry the traits Player Core lists for them', () => {
    expect(named('Bear')?.data).toMatchObject({
      block: { attacks: [{ traits: [] }, { traits: ['agile'] }] },
    });

    expect(named('Cat')?.data).toMatchObject({
      block: { attacks: [{ traits: ['finesse'] }, { traits: ['agile', 'finesse'] }] },
    });

    expect(named('Horse')?.data).toMatchObject({ block: { attacks: [{ traits: ['agile'] }] } });
  });

  test('all 26 attacks match the Archives of Nethys animal companion pages', () => {
    // Read from Companions.aspx?ID=66-83 (not the book): each attack as slug, traits, dice and damage type.
    const expected = {
      Ape: ['fist||1d8 bludgeoning'],
      'Arboreal Sapling': ['branch||1d8 bludgeoning'],
      Badger: ['jaws||1d8 piercing', 'claw|agile|1d6 slashing'],
      Bat: ['jaws|finesse|1d6 piercing', 'wing|agile,finesse|1d4 slashing'],
      Bear: ['jaws||1d8 piercing', 'claw|agile|1d6 slashing'],
      Bird: ['jaws|finesse|1d6 piercing', 'talon|agile,finesse|1d4 slashing'],
      Boar: ['tusk||1d8 piercing'],
      Cat: ['jaws|finesse|1d6 piercing', 'claw|agile,finesse|1d4 slashing'],
      Crocodile: ['jaws||1d8 piercing', 'tail|finesse|1d6 bludgeoning'],
      Dromaeosaur: ['jaws|finesse|1d8 piercing', 'talon|agile,finesse|1d6 slashing'],
      Horse: ['hoof|agile|1d6 bludgeoning'],
      'Horse (Large)': ['hoof|agile|1d6 bludgeoning'],
      'Riding Drake': ['jaws||1d8 piercing', 'tail||1d6 bludgeoning'],
      Scorpion: ['stinger||1d6 piercing', 'pincer|agile|1d6 slashing'],
      Shark: ['jaws||1d8 piercing'],
      Snake: ['jaws|finesse|1d8 piercing'],
      Wolf: ['jaws|finesse|1d8 piercing'],
    } satisfies Record<string, Array<string>>;

    const read = Object.fromEntries(
      SPECIES.map(({ name, data }) => [
        String(name),
        ('block' in data ? data.block.attacks : []).map(
          ({ slug, traits, damage }) => `${slug}|${traits.join(',')}|${damage.dice}${damage.die} ${damage.damageType}`,
        ),
      ]),
    );

    expect(read).toEqual(expected);
    expect(Object.values(expected).flat()).toHaveLength(26);
  });

  test("the scorpion's stinger poison is a special rule of the species, not of the attack", () => {
    expect(named('Scorpion')?.data).toMatchObject({
      block: { special: [expect.stringContaining('additional 1d4 poison damage or 2d4 poison damage')] },
    });
  });

  test('the bird flies 60 feet and its land Speed is 10', () => {
    expect(named('Bird')?.data).toMatchObject({ block: { speed: 10, movement: { fly: 60 } } });
  });
});
