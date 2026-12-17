import { describe, expect, test } from 'bun:test';

import { PredicateFacts } from '@pioneer/rules/predicate';
import { RollOption, StatisticDefinition, StatisticKind } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES, PLAYER_CORE_PROFICIENCY_BONUS, predicateTable } from '@pioneer/rules/sdk/testing';
import type { JsonObject, PredicateTableJson, RuleJson } from '@pioneer/rules/sdk/testing';

import { deriveStatistics } from './derive-statistics';
import { StatisticInputsJson } from './statistic-inputs';
import { deriveStrikes } from './strikes';
import type { Strike } from './strikes';
import { inPlay, wielded } from './testing';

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
  traits: [],
  damage: { dice: 1, die: 'd8', damageType: 'slashing' },
};

const SWORD = { ...LONGSWORD, group: 'sword', rollOptions: ['group:sword', 'melee'] };
const ELEMENT = { key: 'CriticalSpecialization' };

const only = (option: string): RuleJson => ({ ...ELEMENT, predicate: predicateTable([option]) });

/** The roll options the character has, and its proficiency ranks by selector. */
interface Given {
  readonly options?: ReadonlyArray<string>;
  readonly ranks?: Readonly<Record<string, string>>;
}

const RAGING: ReadonlyArray<string> = ['self:effect:rage'];
const TRAINED = { 'attack:martial': 'trained' };

/** The first Strike of a level 5 character wielding `weapon`, with `CriticalSpecialization` elements in play. */
function strikeOf(elements: ReadonlyArray<RuleJson>, weapon: JsonObject, given: Given = {}): Strike | undefined {
  const inputs = StatisticInputsJson.parse({
    level: 5,
    attributes: { str: 4, dex: 3, con: 0, int: 0, wis: 0, cha: 0 },
    ranks: given.ranks ?? TRAINED,
    // SAFETY: the weapon is a test weapon with a slug; wielded() only needs that to build its inputs.
    weapons: [wielded(weapon as { slug: string })],
  });

  const content = { definitions: DEFINITIONS, proficiencyBonus: PLAYER_CORE_PROFICIENCY_BONUS };

  const facts = new PredicateFacts(
    (given.options ?? RAGING).map((option) => RollOption.parse(option)),
    CORE_NAMESPACES,
  );

  const rules = elements.map((element, rule) => inPlay(element, `entry-${rule}`, { rule }));
  const modifiers = { rules, facts };
  const results = deriveStatistics(content, inputs, modifiers);

  return deriveStrikes(inputs.weapons ?? [], results, {
    inputs: modifiers,
    scope: { statistics: content, character: inputs },
  })[0];
}

describe('CriticalSpecialization', () => {
  test('gives the weapon group effect to the damage note of a critical hit', () => {
    const strike = strikeOf([ELEMENT], SWORD);
    expect(strike?.notes.map(({ roll, outcome }) => [roll, outcome])).toEqual([['damage', ['criticalSuccess']]]);
    expect(JSON.stringify(strike?.notes.at(0)?.text)).toContain('off-guard until the start of your next turn');
  });

  test('gives nothing to a weapon without a group', () => {
    expect(strikeOf([ELEMENT], LONGSWORD)?.notes).toEqual([]);
  });

  test('reads its predicate over the weapon roll options and the character facts', () => {
    expect(strikeOf([only('item:group:sword')], SWORD)?.notes).toHaveLength(1);
    expect(strikeOf([only('item:group:axe')], SWORD)?.notes).toEqual([]);
    expect(strikeOf([only('self:effect:rage')], SWORD)?.notes).toHaveLength(1);
  });

  test('a weapon listed by base gets it from the level the element gates on', () => {
    const gated = {
      ...ELEMENT,
      predicate: {
        nodes: [{ gte: ['self:level', 5] }, 'item:base:longsword', 'item:base:katana', { or: [1, 2] }],
        roots: [0, 3],
      },
    };

    const listed = { ...SWORD, rollOptions: ['base:longsword'] };

    expect(strikeOf([gated], listed, { options: ['self:level:5'] })?.notes).toHaveLength(1);
    expect(strikeOf([gated], listed, { options: ['self:level:4'] })?.notes).toEqual([]);
    expect(strikeOf([gated], SWORD, { options: ['self:level:5'] })?.notes).toEqual([]);
  });

  test('a weapon carrying a tag gets it from an element that reads the tag, and one without does not', () => {
    const tagged = { ...SWORD, rollOptions: ['group:sword', 'tag:improvised'] };

    expect(strikeOf([only('item:tag:improvised')], tagged)?.notes).toHaveLength(1);
    expect(strikeOf([only('item:tag:improvised')], SWORD)?.notes).toEqual([]);
  });

  test('an element that reads a pick reaches the weapon the character picked, and not another', () => {
    const picked = { ...SWORD, rollOptions: ['group:sword', 'picked:weapon'] };

    expect(strikeOf([only('item:picked:weapon')], picked)?.notes).toHaveLength(1);
    expect(strikeOf([only('item:picked:weapon')], SWORD)?.notes).toEqual([]);
  });

  test('an alternate element shows its text and persistent damage beside the specialization of the group', () => {
    const alternate = {
      ...ELEMENT,
      alternate: true,
      text: [{ type: 'paragraph', content: [{ type: 'text', text: 'The target is wreathed in flame.' }] }],
      damageDice: { formula: '1d6', damageType: 'fire' },
    };

    const text = strikeOf([ELEMENT, alternate], SWORD)?.notes.map((note) => JSON.stringify(note.text));

    expect(text).toHaveLength(2);
    expect(text?.at(0)).toContain('off-guard until the start of your next turn');
    expect(text?.at(1)).toContain('The target is wreathed in flame.');
    expect(text?.at(1)).toContain('The target takes 1d6 persistent fire damage.');
  });

  test('an alternate element gives nothing to a weapon without a group', () => {
    const alternate = {
      ...ELEMENT,
      alternate: true,
      text: [{ type: 'paragraph', content: [{ type: 'text', text: 'The target is wreathed in flame.' }] }],
    };

    expect(strikeOf([alternate], LONGSWORD)?.notes).toEqual([]);
  });

  test('the epithet pair shows only while its toggle is on: the group effect, and the alternate beside it', () => {
    const toggle = 'option:epithet-critical-specialization';
    const base = { ...ELEMENT, predicate: predicateTable([toggle]) };

    const alternate = {
      ...base,
      alternate: true,
      text: [{ type: 'paragraph', content: [{ type: 'text', text: 'You plunder vitality.' }] }],
    };

    expect(strikeOf([base, alternate], SWORD, { options: [toggle] })?.notes).toHaveLength(2);
    expect(strikeOf([base, alternate], SWORD, { options: [] })?.notes).toEqual([]);
  });

  test('an alternate element with no words and no damage gives nothing', () => {
    expect(strikeOf([{ ...ELEMENT, alternate: true }], SWORD)?.notes).toEqual([]);
  });

  test('a rank-gated element reaches a weapon the character is expert with, and not one it is trained with', () => {
    const gated = { ...ELEMENT, predicate: { nodes: [{ gte: ['item:proficiency:rank', 2] }], roots: [0] } };
    const options = ['self:level:5'];

    expect(strikeOf([gated], SWORD, { options, ranks: { 'attack:martial': 'expert' } })?.notes).toHaveLength(1);
    expect(strikeOf([gated], SWORD, { options, ranks: { 'attack:martial': 'master' } })?.notes).toHaveLength(1);
    expect(strikeOf([gated], SWORD, { options, ranks: { 'attack:martial': 'trained' } })?.notes).toEqual([]);
  });

  test('a rank-gated element reads a favoured weapon at the better of its category rank and the favoured weapon rank', () => {
    const gated = { ...ELEMENT, predicate: { nodes: [{ gte: ['item:proficiency:rank', 3] }], roots: [0] } };
    const ranks = { 'attack:martial': 'expert', 'attack:favored-weapon': 'master' };

    expect(strikeOf([gated], { ...SWORD, favored: true }, { options: [], ranks })?.notes).toHaveLength(1);
    expect(strikeOf([gated], SWORD, { options: [], ranks })?.notes).toEqual([]);
  });

  test('a grievous element adds the further benefit of the weapon group, not the specialization itself', () => {
    const notes = strikeOf([{ ...ELEMENT, grievous: true }], SWORD)?.notes;

    expect(notes?.map(({ roll, outcome }) => [roll, outcome])).toEqual([['damage', ['criticalSuccess']]]);
    expect(JSON.stringify(notes?.at(0)?.text)).toContain('Grievous (sword).');
    expect(JSON.stringify(notes?.at(0)?.text)).toContain('off-guard until the end of your next turn');
  });

  test('a grievous element gives nothing to a group it has no benefit for, or to a weapon with none', () => {
    const bomb = { ...LONGSWORD, group: 'bomb', rollOptions: ['group:bomb'] };

    expect(strikeOf([{ ...ELEMENT, grievous: true }], bomb)?.notes).toEqual([]);
    expect(strikeOf([{ ...ELEMENT, grievous: true }], LONGSWORD)?.notes).toEqual([]);
  });

  test('an etched grievous element does not reach a weapon its rune is not etched onto', () => {
    expect(strikeOf([{ ...ELEMENT, grievous: true, etched: true }], SWORD)?.notes).toEqual([]);
  });

  test('is given once when two elements reach the same group', () => {
    expect(strikeOf([ELEMENT, ELEMENT], SWORD)?.notes).toHaveLength(1);
  });
});

/** A sword whose roll options are `options`, in the weapon group they name. */
const weaponOf = (options: ReadonlyArray<string>): JsonObject => ({
  ...SWORD,
  group: options.find((option) => option.startsWith('group:'))?.slice('group:'.length),
  rollOptions: options,
});

/** The predicates of the imported class features and feats that gate a specialization on actor and target state. */
describe('CriticalSpecialization gated on actor and target state', () => {
  const STATES: ReadonlyArray<{
    readonly name: string;
    readonly predicate: PredicateTableJson;
    /** The actor and target options that must hold. */
    readonly holds: ReadonlyArray<string>;
    /** The roll options of a weapon the predicate reaches; the sword when absent. */
    readonly weapon?: ReadonlyArray<string>;
    /** The roll options of a weapon it does not reach, with the state holding. */
    readonly without: ReadonlyArray<string>;
  }> = [
    {
      name: 'Ruffian: a sneak attack weapon against an off-guard target',
      predicate: {
        nodes: ['item:tag:sneak-attack', 'target:condition:off-guard', 'item:category:unarmed', { not: 2 }],
        roots: [0, 1, 3],
      },
      holds: ['target:condition:off-guard'],
      weapon: ['group:sword', 'tag:sneak-attack'],
      without: ['group:sword', 'tag:sneak-attack', 'category:unarmed'],
    },
    {
      name: 'Weapon Tricks: an agile or finesse weapon against an off-guard target',
      predicate: {
        nodes: ['target:condition:off-guard', 'item:trait:agile', 'item:trait:finesse', { or: [1, 2] }],
        roots: [0, 3],
      },
      holds: ['target:condition:off-guard'],
      weapon: ['group:sword', 'trait:finesse'],
      without: ['group:sword'],
    },
    {
      name: 'Ranger Weapon Expertise: hunted prey',
      predicate: {
        nodes: ['target:mark:hunted-prey', 'item:category:simple', 'item:category:martial', { or: [1, 2] }],
        roots: [0, 3],
      },
      holds: ['target:mark:hunted-prey'],
      weapon: ['group:sword', 'category:martial'],
      without: ['group:sword', 'category:advanced'],
    },
    {
      name: 'Lesser Creed: the weapon of the deity',
      predicate: { nodes: ['item:deity-favored'], roots: [0] },
      holds: [],
      weapon: ['group:sword', 'deity-favored'],
      without: ['group:sword'],
    },
    {
      name: 'Swashbuckler Weapon Expertise: the class and a rank',
      predicate: {
        nodes: [{ gte: ['item:proficiency:rank', 2] }, 'class:swashbuckler', 'item:category:unarmed', { not: 2 }],
        roots: [0, 1, 3],
      },
      holds: ['class:swashbuckler'],
      without: ['group:sword', 'category:unarmed'],
    },
    {
      name: 'Aristocratic Arms: a noble house, a rank and a weapon group',
      predicate: {
        nodes: ['chelaxian-noble-house:narikopolus', { gte: ['item:proficiency:rank', 2] }, 'item:group:bow'],
        roots: [0, 1, 2],
      },
      holds: ['chelaxian-noble-house:narikopolus'],
      weapon: ['group:bow'],
      without: ['group:sword'],
    },
  ];

  const RANKED = { ranks: { 'attack:martial': 'expert' } };

  test.each(STATES)('$name shows only while the state and the weapon hold', ({ predicate, holds, weapon, without }) => {
    const element = { ...ELEMENT, predicate };

    expect(
      strikeOf([element], weaponOf(weapon ?? SWORD.rollOptions), { ...RANKED, options: holds })?.notes,
    ).toHaveLength(1);
    expect(strikeOf([element], weaponOf(without), { ...RANKED, options: holds })?.notes).toEqual([]);
  });

  test.each(STATES.filter(({ holds }) => holds.length > 0))('$name shows nothing without the state', (state) => {
    const element = { ...ELEMENT, predicate: state.predicate };
    const reached = weaponOf(state.weapon ?? SWORD.rollOptions);

    expect(strikeOf([element], reached, { ...RANKED, options: [] })?.notes).toEqual([]);
  });
});
