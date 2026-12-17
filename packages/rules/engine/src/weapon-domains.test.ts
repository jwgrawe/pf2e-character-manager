import { describe, expect, test } from 'bun:test';

import { PredicateFacts } from '@pioneer/rules/predicate';
import { Attribute, Selector, StatisticDefinition, StatisticKind } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES, PLAYER_CORE_PROFICIENCY_BONUS } from '@pioneer/rules/sdk/testing';
import type { JsonObject } from '@pioneer/rules/sdk/testing';

import { deriveStatistics } from './derive-statistics';
import type { RuleInPlay } from './rule-in-play';
import { StatisticInputsJson } from './statistic-inputs';
import type { StatisticResult } from './statistic-result';
import { flatModifier, inPlay, wielded } from './testing';
import { WeaponRoll, weaponDomains } from './weapon-domains';

const DEFINITIONS = [
  StatisticDefinition.parse({
    slug: 'statistic:strike',
    name: 'Strike',
    selector: 'strike',
    domains: ['check', 'attack-roll', 'strike-attack-roll'],
    base: '@weapon.attr + @weapon.prof',
    kind: StatisticKind.Check,
    per: 'weapon',
  }),
  StatisticDefinition.parse({
    slug: 'statistic:strike-damage',
    name: 'Strike Damage',
    selector: 'strike-damage',
    domains: ['damage', 'strike-damage'],
    base: '@weapon.damage',
    kind: StatisticKind.Value,
    per: 'weapon',
  }),
];

const LONGSWORD = {
  slug: 'longsword',
  category: 'martial',
  group: 'sword',
  traits: [],
  rollOptions: ['slug:longsword', 'base:longsword'],
  damage: { dice: 1, die: 'd8', damageType: 'slashing' },
};

const FIST = {
  slug: 'fist',
  category: 'unarmed',
  group: 'brawling',
  traits: ['agile', 'finesse', 'nonlethal', 'unarmed'],
  rollOptions: ['slug:fist', 'trait:agile', 'trait:finesse', 'trait:nonlethal', 'trait:unarmed'],
  damage: { dice: 1, die: 'd4', damageType: 'bludgeoning' },
};

const SHORTBOW = {
  slug: 'shortbow',
  category: 'martial',
  group: 'bow',
  traits: [],
  range: 60,
  damage: { dice: 1, die: 'd6', damageType: 'piercing' },
};

const parsedWeapon = (weapon: JsonObject) =>
  // SAFETY: the weapon is a test weapon with a slug; wielded() only needs that to build its inputs.
  StatisticInputsJson.parse({
    level: 1,
    attributes: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
    ranks: {},
    weapons: [wielded(weapon as { slug: string })],
  }).weapons?.[0];

/** The statistics of a level 1 character with Strength 4 wielding `weapons`, `martial` in martial weapons, under `rules`. */
function statistics(
  weapons: ReadonlyArray<JsonObject>,
  rules: ReadonlyArray<RuleInPlay>,
  martial = 'trained',
): ReadonlyMap<Selector, StatisticResult> {
  const inputs = StatisticInputsJson.parse({
    level: 1,
    attributes: { str: 4, dex: 3, con: 0, int: 0, wis: 0, cha: 0 },
    ranks: { 'attack:martial': martial, 'attack:unarmed': 'trained' },
    // SAFETY: the weapons are test weapons with a slug; wielded() only needs that to build their inputs.
    weapons: weapons.map((weapon) => wielded(weapon as { slug: string })),
  });

  const content = { definitions: DEFINITIONS, proficiencyBonus: PLAYER_CORE_PROFICIENCY_BONUS };

  return deriveStatistics(content, inputs, { rules, facts: new PredicateFacts([], CORE_NAMESPACES) });
}

const total = (results: ReadonlyMap<Selector, StatisticResult>, selector: string): number | undefined => {
  const result = results.get(Selector.parse(selector));

  return result?.ok === true ? result.total : undefined;
};

describe('weaponDomains', () => {
  test("names a melee weapon's damage domains as Foundry pf2e does", () => {
    const longsword = parsedWeapon(LONGSWORD);

    expect(longsword === undefined ? [] : weaponDomains(longsword, WeaponRoll.Damage).map(String)).toEqual([
      'weapon-damage',
      'melee-damage',
      'melee-strike-damage',
      'longsword-damage',
      'sword-weapon-group-damage',
      'longsword-base-type-damage',
    ]);
  });

  test("names an unarmed attack's attack domains, with the attribute it is made with", () => {
    const fist = parsedWeapon(FIST);

    expect(fist === undefined ? [] : weaponDomains(fist, WeaponRoll.Attack, Attribute.Dexterity).map(String)).toEqual([
      'unarmed-attack-roll',
      'melee-attack-roll',
      'melee-strike-attack-roll',
      'fist-attack',
      'brawling-weapon-group-attack',
      'dex-attack',
    ]);
  });

  test('names a ranged weapon ranged', () => {
    const shortbow = parsedWeapon(SHORTBOW);
    const domains = shortbow === undefined ? [] : weaponDomains(shortbow, WeaponRoll.Damage).map(String);

    expect(domains).toContain('ranged-strike-damage');
    expect(domains).not.toContain('melee-damage');
  });
});

describe("a weapon's Strike statistics are in its Foundry domains (E1)", () => {
  test('Weapon Specialization on weapon-damage and unarmed-damage reaches each Strike damage once', () => {
    const specialization = inPlay(
      { ...flatModifier('untyped', 2, ['unarmed-damage', 'weapon-damage']), slug: 'weapon-specialization' },
      'weapon-specialization',
    );

    const results = statistics([LONGSWORD, FIST], [specialization]);

    expect(total(results, 'strike-damage:longsword')).toBe(4 + 2);
    expect(total(results, 'strike-damage:fist')).toBe(4 + 2);
  });

  test('a bonus to one group, one base weapon or to melee damage reaches only those', () => {
    const swords = inPlay(flatModifier('circumstance', 1, ['sword-weapon-group-damage']), 'swords');
    const melee = inPlay(flatModifier('status', 1, ['melee-strike-damage']), 'melee');
    const results = statistics([LONGSWORD, SHORTBOW], [swords, melee]);

    expect(total(results, 'strike-damage:longsword')).toBe(4 + 1 + 1);
    expect(total(results, 'strike-damage:shortbow')).toBe(0);
  });

  test('a bonus to Dexterity-based attacks reaches a finesse attack made with Dexterity only', () => {
    const dexterous = inPlay(flatModifier('circumstance', 1, ['dex-attack']), 'dexterous');
    const results = statistics([LONGSWORD, SHORTBOW], [dexterous]);

    expect(total(results, 'strike:shortbow')).toBe(3 + 3 + 1);
    expect(total(results, 'strike:longsword')).toBe(4 + 3);
  });

  test("a damage bonus whose predicate reads the weapon's trait under item: reaches only a weapon with it (E4)", () => {
    const finesse = inPlay(
      {
        ...flatModifier('untyped', 2, ['melee-strike-damage']),
        predicate: { nodes: ['item:trait:finesse'], roots: [0] },
      },
      'finesse-damage',
    );

    const results = statistics([LONGSWORD, FIST], [finesse]);

    expect(total(results, 'strike-damage:longsword')).toBe(4);
    expect(total(results, 'strike-damage:fist')).toBe(4 + 2);
  });

  test("Weapon Specialization's predicate reads the character's proficiency with the weapon under item:", () => {
    const specialization = inPlay(
      {
        ...flatModifier('untyped', 2, ['weapon-damage']),
        predicate: { nodes: [{ gte: ['item:proficiency:rank', 2] }], roots: [0] },
      },
      'weapon-specialization',
    );

    expect(total(statistics([LONGSWORD], [specialization], 'trained'), 'strike-damage:longsword')).toBe(4);
    expect(total(statistics([LONGSWORD], [specialization], 'expert'), 'strike-damage:longsword')).toBe(4 + 2);
  });
});
