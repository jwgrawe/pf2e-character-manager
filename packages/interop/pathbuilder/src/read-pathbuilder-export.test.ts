import { describe, expect, test } from 'bun:test';

import { BoostSource } from '@pioneer/character/domain';
import { Attribute, Proficiency } from '@pioneer/rules/sdk';

import briarRose from './fixtures/briar-rose.json';
import mordredFixture from './fixtures/mordred.json';
import { ImportKind, PathbuilderName } from './import-kind';
import type { ImportKind as ImportKindType } from './import-kind';
import { IGNORED_BUILD_FIELDS, PathbuilderBuild } from './pathbuilder-export';
import { usesGradualBoosts } from './read-boosts';
import { PathbuilderProblem, readPathbuilderExport } from './read-pathbuilder-export';
import type { PathbuilderImport, PathbuilderInput } from './read-pathbuilder-export';

function read(input: PathbuilderInput): PathbuilderImport {
  const result = readPathbuilderExport(input);

  if (!result.ok) {
    throw new Error(`Expected a readable export, got ${result.problem}`);
  }

  return result.value;
}

function problemOf(input: PathbuilderInput): PathbuilderProblem | undefined {
  const result = readPathbuilderExport(input);

  return result.ok ? undefined : result.problem;
}

function issuePaths(input: PathbuilderInput): ReadonlyArray<ReadonlyArray<PropertyKey>> {
  const result = readPathbuilderExport(input);

  return result.ok ? [] : result.issues.map((issue) => issue.path);
}

function namesOf(value: PathbuilderImport, kind: ImportKindType): ReadonlyArray<string> {
  return value.names.filter((entry) => entry.kind === kind).map((entry) => entry.name);
}

const minimal = {
  success: true,
  build: {
    name: 'Valeros',
    class: 'Fighter',
    level: 1,
    ancestry: 'Human',
    heritage: 'Versatile Human',
    background: 'Farmhand',
    abilities: { str: 18, dex: 14, con: 14, int: 10, wis: 12, cha: 10 },
    feats: [],
  },
};

describe('readPathbuilderExport: golden fixture (Briar Rose)', () => {
  const briar = read(briarRose);

  test('reads identity, level and class with dual class', () => {
    expect<string>(briar.name).toBe('Briar Rose');
    expect<number>(briar.level).toBe(11);
    expect<object>(briar.identity).toEqual({
      ancestry: 'Goloma',
      heritage: 'Vigilant Goloma',
      background: 'Dendrologist',
      classes: ['Animist', 'Druid'],
    });
  });

  test('turns attribute scores into remaster modifiers', () => {
    expect<Record<string, number>>(briar.attributes.toWire()).toEqual({
      [Attribute.Strength]: 0,
      [Attribute.Dexterity]: 3,
      [Attribute.Constitution]: 4,
      [Attribute.Intelligence]: 3,
      [Attribute.Wisdom]: 5,
      [Attribute.Charisma]: 0,
    });
  });

  test('collects every feat, awarded ones included, in export order', () => {
    const feats = namesOf(briar, ImportKind.Feat);
    expect(feats).toHaveLength(32);
    expect(feats.slice(0, 2)).toEqual(['Circle of Spirits', 'Leshy Familiar']);
    expect(feats.at(-1)).toBe('Break Curse');
  });

  test('collects spells from every caster and focus spells, repeats kept', () => {
    const spells = namesOf(briar, ImportKind.Spell);
    expect(spells.filter((name) => name === 'Impaling Spike')).toHaveLength(2);
    expect(spells).toContain('Detect Magic');
    expect(spells).toContain('Oaken Resilience');
    expect(spells).toContain('Cornucopia');
    expect(spells).toContain('Waking Dream');
  });

  test('skips placeholders: unset deity and Pathbuilder\'s "Unarmored" armour rows', () => {
    expect(namesOf(briar, ImportKind.Deity)).toEqual([]);
    expect(namesOf(briar, ImportKind.Item)).not.toContain('Unarmored');
    expect(namesOf(briar, ImportKind.Item)).toHaveLength(19);
  });

  test('keeps the runes of the "Unarmored" clothing row on worn Explorer\'s Clothing', () => {
    const clothing = briar.items.find((item) => item.name === "Explorer's Clothing");
    expect(clothing).toMatchObject({ worn: true, runes: { potency: 2, resilient: 1, property: ['Raiment'] } });
  });

  test('carries rituals, languages and lores with ranks', () => {
    expect(namesOf(briar, ImportKind.Ritual)).toEqual(['Call Spirit']);
    expect(namesOf(briar, ImportKind.Language)).toEqual(['Common', 'Fey', 'Goloma', 'Muan', 'Wildsong']);
    expect<object | undefined>(briar.lores[0]).toEqual({ name: 'Enchantment', rank: Proficiency.Master });
    expect(briar.lores.find((lore) => lore.name === 'Wild Mimic')?.rank).toBe(Proficiency.Untrained);
  });

  test("keeps Pathbuilder's computed values apart, untouched", () => {
    expect(briar.reported.acTotal?.acTotal).toBe(30);
    expect(briar.reported.proficiencies['will']).toBe(6);
    expect(briar.reported.mods['Nature']).toEqual({ 'Potency Bonus': 2 });
  });
});

describe('readPathbuilderExport: formulas', () => {
  const withFormulas = {
    ...mordredFixture,
    build: {
      ...mordredFixture.build,
      formula: [
        { type: 'consumable', known: ['Healing Potion (Minor)', 'Antidote (Lesser)'] },
        { type: 'weapon', known: ['Dagger'] },
      ],
    },
  };

  test('lists the formulas of every group, in export order', () => {
    expect(namesOf(read(withFormulas), ImportKind.Formula)).toEqual([
      'Healing Potion (Minor)',
      'Antidote (Lesser)',
      'Dagger',
    ]);
  });

  test('lists none for the fixtures, whose lists are empty', () => {
    expect(namesOf(read(mordredFixture), ImportKind.Formula)).toEqual([]);
    expect(namesOf(read(briarRose), ImportKind.Formula)).toEqual([]);
  });
});

describe('readPathbuilderExport: golden fixture (Mordred)', () => {
  const mordred = read(mordredFixture);

  test('reads a human champion/oracle dual class at level 12', () => {
    expect<object>(mordred.identity).toEqual({
      ancestry: 'Human',
      heritage: 'Changeling',
      background: 'Cursed',
      classes: ['Champion', 'Oracle'],
    });
    expect<number>(mordred.level).toBe(12);
  });

  test('rounds a partial boost down and reaches +6', () => {
    expect<number>(mordred.attributes.get(Attribute.Strength)).toBe(4);
    expect<number>(mordred.attributes.get(Attribute.Charisma)).toBe(6);
  });

  test('reads equipment stored in containers, weapons and the shield', () => {
    const items = namesOf(mordred, ImportKind.Item);
    expect(items).toContain('Ring of Discretion');
    expect(items.filter((name) => name === 'Bastard Sword')).toHaveLength(2);
    expect(items).toContain('Sturdy Shield (Minor)');
    expect(items).toHaveLength(31 + 5 + 3);
  });

  test('keeps feats chosen through another feat (Natural Ambition, Ancestral Paragon)', () => {
    const feats = namesOf(mordred, ImportKind.Feat);
    expect(feats).toContain('Defensive Advance');
    expect(feats).toContain('Natural Skill');
    expect(feats).toHaveLength(36);
  });

  test('tolerates the shield bonus Pathbuilder writes as text', () => {
    expect(mordred.reported.acTotal?.acTotal).toBe(34);
  });

  test('reads boosts by set: ancestry free boosts with the ancestry, each class of a dual class a set, gradual boosts folded into the next free set', () => {
    expect<ReadonlyArray<ReadonlyArray<unknown>>>(
      mordred.boosts.map(({ source, level, attributes }) => [source, level, attributes]),
    ).toStrictEqual([
      [BoostSource.Ancestry, 1, [Attribute.Strength, Attribute.Charisma]],
      [BoostSource.Background, 1, [Attribute.Charisma, Attribute.Strength]],
      [BoostSource.Class, 1, [Attribute.Strength]],
      [BoostSource.SecondClass, 1, [Attribute.Charisma]],
      [BoostSource.Free, 1, [Attribute.Strength, Attribute.Charisma, Attribute.Constitution, Attribute.Wisdom]],
      [BoostSource.Free, 5, [Attribute.Wisdom, Attribute.Charisma, Attribute.Charisma, Attribute.Intelligence]],
      [BoostSource.Free, 10, [Attribute.Constitution, Attribute.Wisdom, Attribute.Charisma, Attribute.Strength]],
      [BoostSource.Free, 15, [Attribute.Charisma]],
    ]);
  });

  test('keeps the level each gradual boost was taken at, for the sets after 1st level only', () => {
    expect<ReadonlyArray<ReadonlyArray<number> | undefined>>(mordred.boosts.map(({ taken }) => taken)).toStrictEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      [2, 3, 4, 5],
      [7, 8, 9, 10],
      [12],
    ]);

    expect(usesGradualBoosts(mordred.boosts)).toBe(true);
  });
});

describe('readPathbuilderExport', () => {
  test('reads JSON text as well as a parsed object', () => {
    expect(read(JSON.stringify(minimal))).toEqual(read(minimal));
  });

  test('defaults what an older export leaves out', () => {
    const value = read(minimal);
    expect(value.boosts).toEqual([]);
    expect(value.flaws).toEqual([]);
    expect<ReadonlyArray<string>>(value.identity.classes).toEqual(['Fighter']);
    expect(value.lores).toEqual([]);
    expect(namesOf(value, ImportKind.Spell)).toEqual([]);
    expect(value.reported.proficiencies).toEqual({});
  });

  test('reads the ancestry flaws as attributes, in export order, leaving out names it doesn’t know', () => {
    const breakdown = {
      ancestryFree: [],
      ancestryBoosts: [],
      ancestryFlaws: ['Int', 'Luck', 'Cha'],
      backgroundBoosts: [],
      classBoosts: [],
      mapLevelledBoosts: {},
    };

    const abilities = { ...minimal.build.abilities, breakdown };
    const value = read({ ...minimal, build: { ...minimal.build, abilities } });
    expect(value.flaws).toStrictEqual([Attribute.Intelligence, Attribute.Charisma]);
  });

  test('tolerates fields it does not know', () => {
    const extended = { ...minimal, version: 3, build: { ...minimal.build, newThing: { nested: true } } };
    expect(readPathbuilderExport(extended).ok).toBe(true);
  });

  test('rounds odd scores down (ADR-0014)', () => {
    const value = read({ ...minimal, build: { ...minimal.build, abilities: { ...minimal.build.abilities, dex: 9 } } });
    expect<number>(value.attributes.get(Attribute.Dexterity)).toBe(-1);
  });

  test.each([
    ['text that is not JSON', '{ nope'],
    ['JSON that is not an export', { hello: 'world' }],
    ['an export without a build', { success: true }],
    ['a level out of range', { ...minimal, build: { ...minimal.build, level: 21 } }],
    ['a blank name', { ...minimal, build: { ...minimal.build, name: '   ' } }],
    ['an unset ancestry', { ...minimal, build: { ...minimal.build, ancestry: 'Not set' } }],
  ])('refuses %s as malformed', (_label, input) => {
    expect(problemOf(input)).toBe(PathbuilderProblem.Malformed);
  });

  test('reports a failed Pathbuilder export as its own problem', () => {
    expect(problemOf({ success: false })).toBe(PathbuilderProblem.ExportFailed);
  });

  test('points issues at the field that failed', () => {
    expect(issuePaths({ ...minimal, build: { ...minimal.build, name: 'x'.repeat(81) } })).toEqual([['build', 'name']]);
  });
});

describe('readPathbuilderExport feats', () => {
  test('reads every feat row with its type, level and slot label', () => {
    const { feats } = read(mordredFixture);
    expect(feats).toHaveLength(mordredFixture.build.feats.length);
    expect(feats.find((feat) => feat.name === 'Weight of Guilt')).toMatchObject({
      type: 'Class Feat',
      level: 1,
      slot: 'Champion Feat 1',
      slotted: true,
    });
  });

  test('a heritage and an awarded feat fill no slot, and a feat keeps its own choice', () => {
    const { feats } = read(briarRose);
    expect(feats.filter((feat) => !feat.slotted).map((feat) => feat.type)).toContain(
      PathbuilderName.parse('Awarded Feat'),
    );
    expect(feats.find((feat) => feat.name === 'Vigilant Goloma')?.slotted).toBe(false);
    expect(feats.find((feat) => feat.name === 'Skill Training')?.choice).toBe(PathbuilderName.parse('Intimidation'));
  });
});

describe('the fields of an export the reader leaves out', () => {
  const readFields = Object.keys(PathbuilderBuild.shape);
  const ignored = Object.keys(IGNORED_BUILD_FIELDS);

  test('are all recorded: a field of a fixture is read, or dropped with a reason', () => {
    for (const fixture of [mordredFixture, briarRose]) {
      const neither = Object.keys(fixture.build).filter((key) => !readFields.includes(key) && !ignored.includes(key));
      expect(neither).toStrictEqual([]);
    }
  });

  test('are not also read, so a field that gains a reader leaves the list', () => {
    expect(ignored.filter((key) => readFields.includes(key))).toStrictEqual([]);
  });
});
