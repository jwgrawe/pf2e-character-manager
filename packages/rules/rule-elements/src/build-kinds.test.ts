import { describe, expect, test } from 'bun:test';

import { contentId, EntrySlug, PackId, RulesMessage } from '@pioneer/rules/core';
import type { JsonValue } from '@pioneer/rules/core';
import { fieldIssues, message, ValidationMessage } from '@pioneer/shared/kernel';
import type { FieldIssue } from '@pioneer/shared/kernel';

import { ContentEntry } from './typed-content-entry';

function issues(value: JsonValue): ReadonlyArray<FieldIssue> {
  const result = ContentEntry.safeParse(value);

  return result.success ? [] : fieldIssues(result.error.issues);
}

/** Each issue as `<path> <message key>`, sorted. */
function found(value: JsonValue): ReadonlyArray<string> {
  return issues(value)
    .map((issue) => `${issue.path.join('.')} ${issue.message.key}`)
    .toSorted();
}

const PACK = 'player-core';
const idOf = (slug: string): string => contentId(PackId.parse(PACK), EntrySlug.parse(slug));
const prose = (text: string): Array<unknown> => [{ type: 'paragraph', content: [{ type: 'text', text }] }];

/** The fields every entry carries, before its kind and data. */
interface Envelope {
  readonly id: string;
  readonly pack: string;
  readonly slug: string;
  readonly name: string;
  readonly rarity: string;
  readonly traits: ReadonlyArray<string>;
  readonly sources: ReadonlyArray<unknown>;
  readonly description: ReadonlyArray<unknown>;
  readonly rules: ReadonlyArray<unknown>;
}

/** The envelope of a Player Core entry, without its kind and data. */
function entry(slug: string, name: string): Envelope {
  return {
    id: idOf(slug),
    pack: PACK,
    slug,
    name,
    rarity: 'common',
    traits: [],
    sources: [{ kind: 'book', book: 'player-core', page: 42 }],
    description: prose(name),
    rules: [],
  };
}

const FREE = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

const elf = {
  ...entry('ancestry:elf', 'Elf'),
  kind: 'ancestry',
  traits: ['elf', 'humanoid'],
  data: {
    hitPoints: 6,
    size: 'medium',
    speed: 30,
    boosts: [['dex'], ['int'], FREE],
    flaws: ['con'],
    languages: [idOf('language:common'), idOf('language:elven')],
    additionalLanguages: { count: 1, options: [idOf('language:draconic'), idOf('language:gnomish')] },
    vision: idOf('sense:low-light-vision'),
    reach: 5,
  },
};

const ancientElf = {
  ...entry('heritage:ancient-elf', 'Ancient Elf'),
  kind: 'heritage',
  data: { ancestry: idOf('ancestry:elf') },
};

const changeling = { ...entry('heritage:changeling', 'Changeling'), kind: 'heritage', data: {} };

const farmhand = {
  ...entry('background:farmhand', 'Farmhand'),
  kind: 'background',
  rules: [
    { key: 'Proficiency', selector: 'skill:athletics', rank: 'trained' },
    { key: 'Proficiency', selector: 'skill:lore:farming', rank: 'trained' },
    { key: 'GrantItem', item: idOf('feat:assurance') },
  ],
  data: { boosts: [['con', 'wis'], FREE] },
};

/** A `ChoiceSet` element for a class feat at `level`. */
interface ClassFeatChoice {
  readonly key: string;
  readonly flag: string;
  readonly choices: object;
  readonly predicate: object;
}

const classFeats = (level: number): ClassFeatChoice => ({
  key: 'ChoiceSet',
  flag: `class-feat-${level}`,
  choices: {
    kind: 'feat',
    filter: { nodes: ['item:trait:fighter', { lte: ['item:level', 'self:level'] }], roots: [0, 1] },
  },
  predicate: { nodes: [{ gte: ['self:level', level] }], roots: [0] },
});

const fighter = {
  ...entry('class:fighter', 'Fighter'),
  kind: 'class',
  rules: [
    { key: 'Proficiency', selector: 'perception', rank: 'expert' },
    { key: 'Proficiency', selector: 'save:fortitude', rank: 'expert' },
    { key: 'GrantItem', item: idOf('class-feature:reactive-strike') },
    classFeats(1),
    classFeats(2),
    {
      key: 'GrantItem',
      item: idOf('class-feature:bravery'),
      predicate: { nodes: [{ gte: ['self:level', 3] }], roots: [0] },
    },
  ],
  data: { keyAttribute: ['str', 'dex'], hitPoints: 10, additionalSkills: 3 },
};

const reactiveStrike = {
  ...entry('class-feature:reactive-strike', 'Reactive Strike'),
  kind: 'class-feature',
  level: 1,
  rules: [{ key: 'GrantItem', item: idOf('action:reactive-strike') }],
  data: {},
};

const suddenCharge = {
  ...entry('feat:sudden-charge', 'Sudden Charge'),
  kind: 'feat',
  level: 1,
  traits: ['fighter', 'flourish', 'open'],
  data: { category: 'class', action: { cost: 'two' } },
};

const additionalLore = {
  ...entry('feat:additional-lore', 'Additional Lore'),
  kind: 'feat',
  level: 1,
  traits: ['general', 'skill'],
  display: { category: 'grant-only' },
  data: { category: 'skill', prerequisites: prose('trained in Lore'), maxTakable: 'unlimited' },
};

const fighterArchetype = {
  ...entry('archetype:fighter-archetype', 'Fighter'),
  kind: 'archetype',
  data: { dedication: idOf('feat:fighter-dedication'), multiclass: idOf('class:fighter') },
};

const pharasma = {
  ...entry('deity:pharasma', 'Pharasma'),
  kind: 'deity',
  data: {
    category: 'deity',
    domains: { primary: ['death', 'fate', 'healing', 'knowledge'], alternate: ['soul', 'time', 'vigil'] },
    font: ['heal'],
    attributes: ['con', 'wis'],
    skills: ['skill:medicine'],
    weapons: ['dagger'],
    spells: [
      { rank: 1, spell: idOf('spell:mindlink') },
      { rank: 3, spell: idOf('spell:ghostly-weapon') },
      { rank: 4, spell: idOf('spell:vision-of-death') },
    ],
  },
};

describe('build kinds', () => {
  test.each([
    ['an ancestry', elf],
    ['a heritage of one ancestry', ancientElf],
    ['a versatile heritage', changeling],
    ['a background', farmhand],
    ['a class with its progression in rules', fighter],
    ['a class feature that grants an action', reactiveStrike],
    ['a feat used as an action', suddenCharge],
    ['a feat with prerequisites taken any number of times', additionalLore],
    ['a multiclass archetype', fighterArchetype],
    ['a deity', pharasma],
    [
      'a sanctified deity',
      { ...pharasma, data: { ...pharasma.data, sanctification: { modal: 'can', what: ['holy', 'unholy'] } } },
    ],
  ])('accepts %s', (_name, value) => {
    expect(issues(value)).toStrictEqual([]);
  });

  test('a boost lists each attribute once, and at least one', () => {
    const repeated = { ...elf, data: { ...elf.data, boosts: [['dex', 'dex'], []] } };

    expect(issues(repeated)).toStrictEqual([
      { path: ['data', 'boosts', 0, 1], message: message(RulesMessage.ListDuplicate, { value: 'dex' }) },
      { path: ['data', 'boosts', 1], message: message(ValidationMessage.TooSmall, { origin: 'array', minimum: 1 }) },
    ]);
  });

  test('lists name each language and attribute once', () => {
    const common = idOf('language:common');
    const repeated = { ...elf, data: { ...elf.data, flaws: ['con', 'con'], languages: [common, common] } };

    expect(found(repeated)).toStrictEqual([
      `data.flaws.1 ${RulesMessage.ListDuplicate}`,
      `data.languages.1 ${RulesMessage.ListDuplicate}`,
    ]);
  });

  test('a class may leave its key attribute to a class feature, but names each option once', () => {
    expect(found({ ...fighter, data: { ...fighter.data, keyAttribute: [] } })).toStrictEqual([]);
    expect(found({ ...fighter, data: { ...fighter.data, keyAttribute: ['str', 'str'] } })).toStrictEqual([
      `data.keyAttribute.1 ${RulesMessage.ListDuplicate}`,
    ]);
  });

  test('a class names each skill increase level once', () => {
    const twice = { ...fighter, data: { ...fighter.data, skillIncreaseLevels: [3, 5, 5] } };

    expect(found(twice)).toStrictEqual([`data.skillIncreaseLevels.2 ${RulesMessage.ListDuplicate}`]);
  });

  test('feats and class features always have a level', () => {
    const { level: _featLevel, ...unlevelledFeat } = suddenCharge;
    const { level: _featureLevel, ...unlevelledFeature } = reactiveStrike;

    expect(found(unlevelledFeat)).toStrictEqual([`level ${ValidationMessage.InvalidType}`]);
    expect(found(unlevelledFeature)).toStrictEqual([`level ${ValidationMessage.InvalidType}`]);
  });

  test("checks a feat's category, takes and action", () => {
    const invalid = {
      ...suddenCharge,
      data: { category: 'archetype', maxTakable: 0, action: { cost: 'reaction' } },
    };

    expect(found(invalid)).toStrictEqual([
      `data.action.trigger ${RulesMessage.ActionReactionTrigger}`,
      `data.category ${ValidationMessage.InvalidValue}`,
      `data.maxTakable ${ValidationMessage.TooSmall}`,
    ]);
  });

  test('a deity grants one spell per rank', () => {
    const twice = {
      ...pharasma,
      data: { ...pharasma.data, spells: [...pharasma.data.spells, { rank: 1, spell: idOf('spell:spirit-link') }] },
    };

    expect(issues(twice)).toStrictEqual([
      { path: ['data', 'spells', 3, 'rank'], message: message(RulesMessage.DeitySpellRank, { rank: 1 }) },
    ]);
  });

  test("checks a deity's category, font and sanctification", () => {
    const invalid = {
      ...pharasma,
      data: {
        ...pharasma.data,
        category: 'demigod',
        font: ['heal', 'heal'],
        sanctification: { modal: 'may', what: [] },
        spells: [{ rank: 11, spell: idOf('spell:heal') }],
      },
    };

    expect(found(invalid)).toStrictEqual([
      `data.category ${ValidationMessage.InvalidValue}`,
      `data.font.1 ${RulesMessage.ListDuplicate}`,
      `data.sanctification.modal ${ValidationMessage.InvalidValue}`,
      `data.sanctification.what ${ValidationMessage.TooSmall}`,
      `data.spells.0.rank ${ValidationMessage.TooBig}`,
    ]);
  });

  test('a philosophy grants no font, domains or spells', () => {
    const philosophy = { ...pharasma, data: { ...pharasma.data, category: 'philosophy' } };

    const empty = {
      ...philosophy,
      data: { ...philosophy.data, domains: { primary: [], alternate: [] }, font: [], spells: [] },
    };

    expect(found(philosophy)).toStrictEqual([
      `data.domains.alternate ${RulesMessage.DeityPhilosophy}`,
      `data.domains.primary ${RulesMessage.DeityPhilosophy}`,
      `data.font ${RulesMessage.DeityPhilosophy}`,
      `data.spells ${RulesMessage.DeityPhilosophy}`,
    ]);
    expect(issues(empty)).toStrictEqual([]);
  });

  test('divine skills are skill selectors', () => {
    expect(found({ ...pharasma, data: { ...pharasma.data, skills: ['skill:lore:boneyard', 'ac'] } })).toStrictEqual([
      `data.skills.1 ${RulesMessage.SkillSelector}`,
    ]);
  });

  test('a feat taken only at 1st level is a 1st-level feat', () => {
    const lineage = { ...suddenCharge, data: { ...suddenCharge.data, onlyLevel1: true } };

    expect(issues(lineage)).toStrictEqual([]);
    expect(issues({ ...lineage, level: 2 })).toStrictEqual([
      { path: ['level'], message: message(RulesMessage.FeatOnlyLevel1) },
    ]);
  });

  test('rejects data fields a kind does not have', () => {
    expect(found({ ...farmhand, data: { ...farmhand.data, trainedSkills: ['athletics'] } })).toStrictEqual([
      `data.trainedSkills ${ValidationMessage.UnrecognizedKeys}`,
    ]);
    expect(found({ ...fighter, data: { ...fighter.data, classFeatLevels: [1, 2] } })).toStrictEqual([
      `data.classFeatLevels ${ValidationMessage.UnrecognizedKeys}`,
    ]);
    expect(found({ ...changeling, data: { versatile: true } })).toStrictEqual([
      `data.versatile ${ValidationMessage.UnrecognizedKeys}`,
    ]);
  });
});
